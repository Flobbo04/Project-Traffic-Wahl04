// spacetime.js – mitlaufendes Weg-Zeit-Diagramm (wie Aufgabe 8, aber live)
import { rdylgnCss } from './colors.js';

export class SpaceTimeDiagram {
  constructor(canvas, { window = 120, sampleEvery = 0.5 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.window = window;           // angezeigtes Zeitfenster in s
    this.sampleEvery = sampleEvery; // Abtastung des Diagramms in s Simulationszeit
    this.reset();
  }

  reset() {
    this.samples = [];
    this.nextSample = 0;
  }

  // Nach jedem Simulationsschritt aufrufen
  maybeSample(sim) {
    if (sim.t + 1e-9 < this.nextSample) return;
    this.samples.push({ t: sim.t, x: Float32Array.from(sim.x), v: Float32Array.from(sim.v) });
    this.nextSample = sim.t + this.sampleEvery;
    const tMin = sim.t - this.window;
    while (this.samples.length && this.samples[0].t < tMin) this.samples.shift();
  }

  draw(sim) {
    const { canvas, ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { l: 40, r: 8, t: 8, b: 26 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const L = sim.params.L;
    const t1 = Math.max(sim.t, this.window), t0 = t1 - this.window;
    const px = (t) => pad.l + ((t - t0) / this.window) * pw;
    const py = (x) => pad.t + ph - (x / L) * ph;

    ctx.fillStyle = '#fbfbfa';
    ctx.fillRect(pad.l, pad.t, pw, ph);

    for (const s of this.samples) {
      const X = px(s.t);
      for (let n = 0; n < s.x.length; n++) {
        ctx.fillStyle = rdylgnCss(s.v[n] * 3.6);
        ctx.fillRect(X - 1, py(s.x[n]) - 1, 2.2, 2.2);
      }
    }

    // Achsen
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l + 0.5, pad.t + 0.5, pw, ph);
    ctx.fillStyle = '#333';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const step = this.window <= 60 ? 10 : 20;
    for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) {
      ctx.fillText(`${t}`, px(t), H - pad.b + 13);
    }
    ctx.fillText('Zeit t in s', pad.l + pw / 2, H - 2);
    ctx.textAlign = 'right';
    for (const f of [0, 0.5, 1]) ctx.fillText(`${Math.round(f * L)}`, pad.l - 4, py(f * L) + 4);
    ctx.save();
    ctx.translate(11, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('Position x in m', 0, 0);
    ctx.restore();
  }
}
