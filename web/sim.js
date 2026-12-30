// sim.js – Optimal-Velocity-Modell + explizites Euler-Verfahren
// 1:1-Port der Notebook-Funktionen trafficGap(), trafficVelocity(),
// trafficInitialValues() und trafficEuler() – hier als Einzelschritt,
// damit Δt und Reaktionszeit live verändert werden können.
// Alle Größen in SI-Einheiten (m, s, m/s).

export const DEFAULTS = {
  L: 230,          // Ringlänge in m
  N: 22,           // Anzahl Fahrzeuge
  ell: 4.4,        // Fahrzeuglänge in m
  tau: 0.4,        // mittlere Reaktionszeit in s  (a = 1/tau = 2.5 1/s)
  tauSigma: 0.0,   // Standardabweichung der Reaktionszeit zwischen den Fahrern in s
  dt: 0.01,        // Zeitschritt in s
  vmax: 12.0,      // Geschwindigkeitsparameter in m/s
  sc: 4.5,         // Sicherheitsabstand (Wendepunkt) in m
  w: 3.0,          // Breite des Übergangs in m
  vInit: 30 / 3.6, // Startgeschwindigkeit in m/s
  p: 0.1,          // Störung relativ zur Fahrzeuglänge
  seed: 0,
};

// Reproduzierbarer Zufallsgenerator (NumPys PCG64 lässt sich in JS nicht
// nachbauen – für exakten Abgleich mit Python x0 als Array übergeben).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Untergrenze der Reaktionszeit (Rennfahrer ≈ 0,1 s); verhindert τ ≤ 0
export const TAU_MIN = 0.1;

// Standardnormalverteilte Zufallszahlen (Box-Muller)
export function standardNormals(N, seed) {
  const rand = mulberry32((seed ^ 0x9e3779b9) >>> 0); // eigener Strom, unabhängig von den Startpositionen
  const z = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    const u1 = 1 - rand(), u2 = rand();
    z[n] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  return z;
}

// Reaktionszeit von Fahrer n: τ_n = max(TAU_MIN, τ + σ·z_n)
export const driverTau = (tau, sigma, z) => Math.max(TAU_MIN, tau + sigma * z);

// Modulo mit nicht-negativem Ergebnis wie NumPys %
export const mod = (a, m) => ((a % m) + m) % m;

// trafficVelocity(): optimale Geschwindigkeit V(s), Gleichung (3)
export function optimalVelocity(s, { vmax, sc, w }) {
  return (vmax / 2) * (Math.tanh((s - sc) / w) + Math.tanh(sc / w));
}

// V'(s) – für die Stabilitätsanalyse aus Abschnitt 5.2
export function optimalVelocityDerivative(s, { vmax, sc, w }) {
  const th = Math.tanh((s - sc) / w);
  return (vmax / (2 * w)) * (1 - th * th);
}

// Gleichförmiger Fluss und Stabilität: instabil, wenn V'(s*) > a/2
export function stability(params) {
  const { L, N, ell, tau } = params;
  const sStar = L / N - ell;
  const vStar = optimalVelocity(sStar, params);
  const dV = optimalVelocityDerivative(sStar, params);
  const a = 1 / tau;
  return {
    sStar,
    vStar,
    dV,
    halfA: a / 2,
    unstable: dV > a / 2,
    tauCrit: dV > 0 ? 1 / (2 * dV) : Infinity, // Reaktionszeit, unter der kein Stau entsteht
    density: N / L,                             // Fahrzeuge pro m
  };
}

// trafficInitialValues(): gleichmäßig verteilt + zufällige Störung
export function initialValues({ L, N, ell, vInit, p, seed }) {
  const rand = mulberry32(seed);
  const x = new Float64Array(N);
  const v = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    const delta = (rand() - 0.5) * p * ell; // in [-p*ell/2, p*ell/2)
    x[n] = mod((n * L) / N + delta, L);
    v[n] = vInit;
  }
  return { x, v };
}

// trafficGap(): Lücke zum Vordermann, s_n = ((x_{n+1} - x_n) mod L) - ell
export function computeGaps(x, L, ell, out) {
  const N = x.length;
  for (let n = 0; n < N; n++) out[n] = mod(x[(n + 1) % N] - x[n], L) - ell;
  return out;
}

// Erzeugt eine Simulation. x0/v0 optional (z. B. aus Python exportiert).
export function createSim(userParams = {}, x0 = null, v0 = null) {
  const params = { ...DEFAULTS, ...userParams };
  const init = x0 ? { x: Float64Array.from(x0), v: Float64Array.from(v0) } : initialValues(params);
  params.N = init.x.length;

  const sim = {
    params,
    x: init.x,
    v: init.v,
    s: new Float64Array(params.N),
    // „Persönlichkeit“ jedes Fahrers: z_n > 0 reagiert langsamer (z. B. ältere Fahrer),
    // z_n < 0 schneller (z. B. Rennfahrer). Bleibt fest, wenn τ oder σ verändert werden.
    z: standardNormals(params.N, params.seed),
    t: 0,
    steps: 0,
    collided: false,
    collisionTime: null,
    minGap: Infinity,
  };
  computeGaps(sim.x, params.L, params.ell, sim.s);

  // Ein Schritt des expliziten Euler-Verfahrens, Gleichung (6).
  // Gibt false zurück, wenn eine Kollision erkannt wurde.
  sim.step = function () {
    if (sim.collided) return false;
    const { L, ell, tau, tauSigma, dt } = sim.params;
    const { x, v, s, z } = sim;
    const N = x.length;

    computeGaps(x, L, ell, s); // Lücken VOR der Änderung von x berechnen

    const eps = Number.EPSILON * L;
    for (let n = 0; n < N; n++) {
      if (s[n] < sim.minGap) sim.minGap = s[n];
      if (s[n] < eps) {
        sim.collided = true;
        sim.collisionTime = sim.t;
        sim.collisionCar = n; // dieser Fahrer ist auf seinen Vordermann aufgefahren
        return false;
      }
    }
    for (let n = 0; n < N; n++) {
      const vOld = v[n];
      const a = 1 / driverTau(tau, tauSigma, z[n]); // individuelle Sensitivität a_n = 1/τ_n
      v[n] = vOld + dt * a * (optimalVelocity(s[n], sim.params) - vOld);
      x[n] = mod(x[n] + dt * vOld, L);
    }
    sim.t += dt;
    sim.steps += 1;
    computeGaps(x, L, ell, s);
    return true;
  };

  sim.tauOf = (n) => driverTau(sim.params.tau, sim.params.tauSigma, sim.z[n]);

  sim.tauStats = function () {
    let min = Infinity, max = -Infinity, sum = 0, iMin = 0, iMax = 0;
    for (let n = 0; n < sim.z.length; n++) {
      const t = sim.tauOf(n);
      if (t < min) { min = t; iMin = n; }
      if (t > max) { max = t; iMax = n; }
      sum += t;
    }
    return { min, max, mean: sum / sim.z.length, iMin, iMax };
  };

  sim.stats = function () {
    let vmin = Infinity, vmaxObs = -Infinity, sum = 0;
    for (const vi of sim.v) {
      if (vi < vmin) vmin = vi;
      if (vi > vmaxObs) vmaxObs = vi;
      sum += vi;
    }
    return { vmin, vmax: vmaxObs, vmean: sum / sim.v.length };
  };

  return sim;
}
