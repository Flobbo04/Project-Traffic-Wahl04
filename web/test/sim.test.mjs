// Test der JS-Simulation gegen das Python-Notebook.
// Ausführen im Ordner "web":   node test/sim.test.mjs
import { createSim, computeGaps, stability } from '../sim.js';

let failed = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name} ${info}`);
  if (!ok) failed++;
};
const close = (a, b, tol = 1e-9) => a.every((ai, i) => Math.abs(ai - b[i]) <= tol);

// 1) Aufgabe 3/5: zwei Autos, zwei Euler-Schritte mit Δt = 0,1 s
//    Referenzwerte aus der Python-Implementierung (trafficEuler) berechnet.
{
  const L = (2 * 230) / 22;
  const sim = createSim({ L, dt: 0.1, tau: 0.4 }, [0.5, L / 2], [30 / 3.6, 30 / 3.6]);
  sim.step(); sim.step();
  check('Aufgabe 3: Positionen', close([...sim.x], [2.1447633573606972, 12.137850382941288]));
  check('Aufgabe 3: Geschwindigkeiten', close([...sim.v], [7.9500254204788625, 8.62450291359374]));
  check('Aufgabe 3: Lücken', close([...sim.s], [5.593087025580591, 6.516003883510319]));
}

// 2) Summe der Lücken + N*ell = L bleibt erhalten
{
  const sim = createSim({});
  for (let k = 0; k < 20000; k++) sim.step();
  const s = computeGaps(sim.x, 230, 4.4, new Float64Array(22));
  const sum = s.reduce((a, b) => a + b, 0) + 22 * 4.4;
  check('Erhaltung: Summe der Lücken', Math.abs(sum - 230) < 1e-9, `(${sum})`);
}

// 3) Gleichförmiger Fluss ohne Störung bleibt gleichförmig (Aufgabe 2)
{
  const st = stability({ L: 230, N: 22, ell: 4.4, tau: 0.4, vmax: 12, sc: 4.5, w: 3 });
  const x0 = Array.from({ length: 22 }, (_, n) => (n * 230) / 22);
  const sim = createSim({}, x0, Array(22).fill(st.vStar));
  for (let k = 0; k < 10000; k++) sim.step();
  const st2 = sim.stats();
  check('Gleichförmiger Fluss bleibt stabil', Math.abs(st2.vmax - st2.vmin) < 1e-6,
    `(v* = ${(st.vStar * 3.6).toFixed(2)} km/h)`);
}

// 4) Stabilitätskriterium aus Abschnitt 5.2: V'(s*) = 1,546 > 1,25, τ_c = 0,32 s
{
  const st = stability({ L: 230, N: 22, ell: 4.4, tau: 0.4, vmax: 12, sc: 4.5, w: 3 });
  check('Stabilität V\'(s*)', Math.abs(st.dV - 1.546) < 1e-3, `(${st.dV.toFixed(4)})`);
  check('τ_c ≈ 0,32 s', Math.abs(st.tauCrit - 0.3234) < 1e-3, `(${st.tauCrit.toFixed(4)})`);
}

// 5) Stau nach 600 s: ca. 1 bis 38 km/h (wie im Notebook)
{
  const sim = createSim({ seed: 0 });
  for (let k = 0; k < 60000; k++) sim.step();
  const st = sim.stats();
  check('Stau voll ausgebildet', st.vmin * 3.6 < 3 && st.vmax * 3.6 > 36,
    `(v_min = ${(st.vmin * 3.6).toFixed(2)}, v_max = ${(st.vmax * 3.6).toFixed(2)} km/h)`);
}

// 6) Δt = 0,2 s führt zur Kollision (Aufgabe 9)
{
  const sim = createSim({ dt: 0.2 });
  for (let k = 0; k < 4500 && sim.step(); k++);
  check('Kollision bei Δt = 0,2 s erkannt', sim.collided, `(t = ${sim.collisionTime?.toFixed(1)} s)`);
}

// 7) Streuung der Reaktionszeit: σ = 0 ändert nichts, σ > 0 ergibt verschiedene Fahrer
{
  const a = createSim({ seed: 3 }), b = createSim({ seed: 3, tauSigma: 0 });
  for (let k = 0; k < 5000; k++) { a.step(); b.step(); }
  check('σ = 0 entspricht dem Grundmodell', close([...a.x], [...b.x], 0));

  const c = createSim({ N: 2000, L: 2000 * 230 / 22, tau: 0.5, tauSigma: 0.15, seed: 1 });
  const taus = Array.from({ length: 2000 }, (_, n) => c.tauOf(n));
  const mean = taus.reduce((p, q) => p + q, 0) / taus.length;
  const sd = Math.sqrt(taus.reduce((p, q) => p + (q - mean) ** 2, 0) / taus.length);
  check('Mittelwert und Streuung von τ_n', Math.abs(mean - 0.5) < 0.02 && Math.abs(sd - 0.15) < 0.02,
    `(Mittel ${mean.toFixed(3)} s, σ ${sd.toFixed(3)} s)`);
  check('Untergrenze τ_n ≥ 0,1 s', Math.min(...taus) >= 0.1);

  const d = createSim({ tauSigma: 0.2 });
  const z0 = [...d.z];
  d.params.tauSigma = 0.4;
  check('Fahrertypen bleiben bei Änderung von σ erhalten', close([...d.z], z0, 0));
}

console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle Tests bestanden');
process.exit(failed ? 1 : 0);
