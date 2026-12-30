// main.js – verbindet Simulation, 3D-Szene, Bedienfeld und Weg-Zeit-Diagramm
import { createSim, stability, DEFAULTS } from './sim.js';
import { TrafficScene } from './scene.js';
import { SpaceTimeDiagram } from './spacetime.js';
import { colorbarGradientCss, tauColorbarCss } from './colors.js';

const $ = (id) => document.getElementById(id);
const DT_VALUES = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.3];
const MAX_STEPS_PER_FRAME = 40000; // Schutz gegen Einfrieren bei sehr kleinem Δt

const state = {
  dt: DEFAULTS.dt,
  tau: DEFAULTS.tau,
  tauSigma: DEFAULTS.tauSigma,
  N: DEFAULTS.N,
  keepDensity: false,
  speed: 5,          // Simulationssekunden pro echter Sekunde
  seed: DEFAULTS.seed,
  colorMode: 'speed',
  running: true,
};

const ringLength = () => (state.keepDensity ? (state.N * DEFAULTS.L) / DEFAULTS.N : DEFAULTS.L);

// ---------- Aufbau ----------
const scene = new TrafficScene($('view'));
const diagram = new SpaceTimeDiagram($('stCanvas'));

function updateColorbar() {
  if (state.colorMode === 'tau') {
    $('cbTitle').textContent = 'Reaktionszeit der Fahrer';
    $('colorbar').style.background = tauColorbarCss();
    $('cbLabels').innerHTML = '<span>0,1 s schnell</span><span>0,55 s</span><span>1,0 s langsam</span>';
  } else {
    $('cbTitle').textContent = 'Geschwindigkeit (auch im Weg-Zeit-Diagramm)';
    $('colorbar').style.background = colorbarGradientCss();
    $('cbLabels').innerHTML = '<span>0 km/h</span><span>20</span><span>40 km/h</span>';
  }
}

let sim = null;
let acc = 0;

function restart() {
  const L = ringLength();
  sim = createSim({ L, N: state.N, dt: state.dt, tau: state.tau, tauSigma: state.tauSigma, seed: state.seed });
  if (scene.L !== L) {
    scene.buildRoad(L);
    if (scene.cameraMode !== 'chase') scene.setCameraMode(scene.cameraMode);
  }
  scene.buildCars(state.N, sim.params.ell);
  scene.updateCars(sim, state.colorMode);
  diagram.reset();
  diagram.maybeSample(sim);
  acc = 0;
  $('banner').style.display = 'none';
  setRunning(true);
}

function setRunning(r) {
  state.running = r;
  $('play').textContent = r ? 'Pause' : 'Weiter';
}

// ---------- Bedienfeld ----------
function fmt(x, d = 2) { return x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }); }

function syncLabels() {
  $('dtVal').textContent = `${fmt(state.dt, 3)} s`;
  $('tauVal').textContent = `${fmt(state.tau)} s  (a = ${fmt(1 / state.tau)} 1/s)`;
  $('sigmaVal').textContent = `${fmt(state.tauSigma)} s`;
  $('nVal').textContent = `${state.N}`;
  $('speedVal').textContent = `${state.speed}×`;
}

function initControls() {
  $('dt').value = DT_VALUES.indexOf(state.dt);
  $('tau').value = state.tau;
  $('sigma').value = state.tauSigma;
  $('n').value = state.N;
  $('speed').value = state.speed;
  $('seed').value = state.seed;
  $('keepDensity').checked = state.keepDensity;
  $('colorMode').value = state.colorMode;
  updateColorbar();
  syncLabels();
}

$('dt').addEventListener('input', (e) => {
  state.dt = DT_VALUES[+e.target.value];
  sim.params.dt = state.dt; // live
  syncLabels();
});
$('tau').addEventListener('input', (e) => {
  state.tau = +e.target.value;
  sim.params.tau = state.tau; // live
  syncLabels();
});
$('sigma').addEventListener('input', (e) => {
  state.tauSigma = +e.target.value;
  sim.params.tauSigma = state.tauSigma; // live, Fahrertypen z_n bleiben gleich
  syncLabels();
});
$('n').addEventListener('input', (e) => { state.N = +e.target.value; syncLabels(); });
$('n').addEventListener('change', restart);
$('keepDensity').addEventListener('change', (e) => { state.keepDensity = e.target.checked; restart(); });
$('speed').addEventListener('input', (e) => { state.speed = +e.target.value; syncLabels(); });
$('seed').addEventListener('change', (e) => { state.seed = Math.max(0, Math.floor(+e.target.value || 0)); restart(); });
$('colorMode').addEventListener('change', (e) => { state.colorMode = e.target.value; updateColorbar(); });
$('play').addEventListener('click', () => {
  if (sim.collided) return restart();
  setRunning(!state.running);
});
$('reset').addEventListener('click', restart);
$('bannerReset').addEventListener('click', restart);
$('defaults').addEventListener('click', () => {
  Object.assign(state, { dt: DEFAULTS.dt, tau: DEFAULTS.tau, tauSigma: DEFAULTS.tauSigma, N: DEFAULTS.N,
    keepDensity: false, speed: 5, seed: 0, colorMode: 'speed' });
  initControls();
  restart();
});
document.querySelectorAll('[data-cam]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-cam]').forEach((o) => o.classList.toggle('active', o === b));
    scene.setCameraMode(b.dataset.cam);
  })
);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT') { e.preventDefault(); $('play').click(); }
});

// ---------- Anzeige ----------
let stepsThisSecond = 0, stepsPerSecond = 0, lastRateT = performance.now();

function updateHud() {
  const st = sim.stats();
  const stab = stability(sim.params);
  $('hT').textContent = `${fmt(sim.t, 1)} s`;
  $('hV').textContent = `${fmt(st.vmin * 3.6, 1)} / ${fmt(st.vmean * 3.6, 1)} / ${fmt(st.vmax * 3.6, 1)} km/h`;
  $('hL').textContent = `${fmt(sim.params.L, 1)} m`;
  $('hRho').textContent = `${fmt(stab.density * 1000, 1)} Fz/km`;
  $('hS').textContent = `${fmt(stab.sStar)} m`;
  $('hVs').textContent = `${fmt(stab.vStar * 3.6, 1)} km/h`;
  const ts = sim.tauStats();
  $('hTau').textContent = `${fmt(ts.min)} / ${fmt(ts.mean)} / ${fmt(ts.max)} s`;
  $('hStab').textContent = `${fmt(stab.dV, 3)} ${stab.unstable ? '>' : '≤'} ${fmt(stab.halfA, 3)}`;
  $('hTauC').textContent = Number.isFinite(stab.tauCrit) ? `${fmt(stab.tauCrit, 3)} s` : '–';
  $('hSteps').textContent = stepsPerSecond.toLocaleString('de-DE');
  const badge = $('badge');
  if (stab.sStar <= 0) {
    badge.className = 'badge unstable';
    badge.textContent = 'Zu viele Autos: sie passen nicht auf den Ring';
  } else if (stab.unstable) {
    badge.className = 'badge unstable';
    badge.textContent = 'Gleichförmiger Fluss instabil → Stau entsteht';
  } else {
    badge.className = 'badge stable';
    badge.textContent = 'Gleichförmiger Fluss stabil → kein Stau';
  }
}

function showCollision() {
  const n = sim.collisionCar;
  const cause = sim.params.dt >= 0.1
    ? `Vermutlich ist Δt = ${fmt(sim.params.dt, 3)} s zu groß (numerischer Fehler).`
    : 'Mit kleinerem Δt bliebe sie bestehen: Das OV-Modell achtet nur auf die Lücke, nicht auf die ' +
      'Geschwindigkeit des Vordermanns – bei zu langsamer Reaktion (ab τ ≈ 0,45 s) fährt der Fahrer auf.';
  $('bannerText').textContent =
    `Kollision bei t = ${fmt(sim.collisionTime, 1)} s: Fahrer ${n} (τ = ${fmt(sim.tauOf(n))} s) ` +
    `ist auf Fahrer ${(n + 1) % sim.x.length} aufgefahren. ${cause}`;
  $('banner').style.display = 'block';
  setRunning(false);
}

// ---------- Hauptschleife ----------
let last = performance.now();
function frame(now) {
  const delta = Math.min((now - last) / 1000, 0.1); // max. 0,1 s nachholen (z. B. nach Tabwechsel)
  last = now;

  if (state.running && !sim.collided) {
    acc += state.speed * delta;
    let n = Math.floor(acc / sim.params.dt);
    if (n > MAX_STEPS_PER_FRAME) { n = MAX_STEPS_PER_FRAME; acc = 0; } // Simulation läuft dann langsamer als gewünscht
    else acc -= n * sim.params.dt;
    for (let k = 0; k < n; k++) {
      if (!sim.step()) { showCollision(); break; }
      diagram.maybeSample(sim);
    }
    stepsThisSecond += n;
  }
  if (now - lastRateT > 1000) {
    stepsPerSecond = Math.round((stepsThisSecond * 1000) / (now - lastRateT));
    stepsThisSecond = 0;
    lastRateT = now;
  }

  scene.updateCars(sim, state.colorMode);
  scene.render(sim);
  diagram.draw(sim);
  updateHud();
  requestAnimationFrame(frame);
}

// ---------- Start ----------
(async () => {
  const glb = await scene.loadCarModel();
  console.info(glb ? 'Automodell: assets/models/car.glb' : 'Automodell: prozedural (kein car.glb gefunden)');
  initControls();
  restart();
  scene.setCameraMode('orbit');
  $('loading').style.display = 'none';
  requestAnimationFrame(frame);
})();
