// colors.js – Farbskala 'RdYlGn' wie im Notebook (0 km/h rot … v_range grün)
const STOPS = [
  '#a50026', '#d73027', '#f46d43', '#fdae61', '#fee08b', '#ffffbf',
  '#d9ef8b', '#a6d96a', '#66bd63', '#1a9850', '#006837',
].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

export const V_RANGE_KMH = 40;

// Liefert [r, g, b] im Bereich 0..1 für eine Geschwindigkeit in km/h
export function rdylgn(vKmh, vRange = V_RANGE_KMH) {
  const u = Math.min(Math.max(vKmh / vRange, 0), 1) * (STOPS.length - 1);
  const i = Math.min(Math.floor(u), STOPS.length - 2);
  const f = u - i;
  const a = STOPS[i], b = STOPS[i + 1];
  return [0, 1, 2].map((k) => (a[k] + f * (b[k] - a[k])) / 255);
}

export function rdylgnCss(vKmh, vRange = V_RANGE_KMH) {
  const [r, g, b] = rdylgn(vKmh, vRange);
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

export function colorbarGradientCss(stops = STOPS) {
  const parts = stops.map((c, i) => `rgb(${c.join(',')}) ${(i / (stops.length - 1)) * 100}%`);
  return `linear-gradient(to right, ${parts.join(', ')})`;
}

// Skala für die Reaktionszeit: schnell (blau, Rennfahrer) … langsam (violett, ältere Fahrer)
export const TAU_RANGE = [0.1, 1.0];
const TAU_STOPS = ['#2c7bb6', '#abd9e9', '#ffffbf', '#fdae61', '#d7191c', '#7b3294']
  .map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

export function tauColor(tau) {
  const u = Math.min(Math.max((tau - TAU_RANGE[0]) / (TAU_RANGE[1] - TAU_RANGE[0]), 0), 1) * (TAU_STOPS.length - 1);
  const i = Math.min(Math.floor(u), TAU_STOPS.length - 2);
  const f = u - i;
  const a = TAU_STOPS[i], b = TAU_STOPS[i + 1];
  return [0, 1, 2].map((k) => (a[k] + f * (b[k] - a[k])) / 255);
}

export const tauColorbarCss = () => colorbarGradientCss(TAU_STOPS);
