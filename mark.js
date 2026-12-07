// Erkennt das Zeichen auf dem Platzetikett: Farbe = Ebene, Form = Fach.
// Läuft im Browser (ImageData) und in Tests (gleiches {data, width, height}).

export const LEVEL_COLORS = { 4: [86, 180, 233], 3: [224, 138, 0], 2: [75, 42, 123], 1: [0, 158, 115] };
export const SHAPE_NAMES = { 1: "Dreieck", 2: "Kreis", 3: "Quadrat" };

export function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

const HUES = Object.fromEntries(Object.entries(LEVEL_COLORS).map(([k, c]) => [k, rgb2hsv(...c)[0]]));
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// 0 = keine Ebenenfarbe, sonst 1..4
export function classifyPixel(r, g, b) {
  const [h, s, v] = rgb2hsv(r, g, b);
  if (s < 0.42 || v < 0.2) return 0;
  let best = 0, bd = 1e9;
  for (const k in HUES) { const d = hueDist(h, HUES[k]); if (d < bd) { bd = d; best = +k; } }
  // Dunkle Kanten schwarzer Schrift wirken unter warmem Licht bräunlich-orange: Orange muss hell sein.
  if (best === 3 && v < 0.45) return 0;
  return bd <= 30 ? best : 0;
}

// Ergebnis: { level, shape, ratio, share }  level/shape 0 = nicht erkannt
export function analyzeMark(img) {
  const { data, width: w, height: h } = img;
  const lab = new Uint8Array(w * h);
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let colored = 0;
  for (let i = 0; i < w * h; i++) {
    const c = classifyPixel(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    lab[i] = c; if (c) { counts[c]++; colored++; }
  }
  let level = 0, best = 0;
  for (const k in counts) if (counts[k] > best) { best = counts[k]; level = +k; }
  const share = best / (w * h);
  if (!level || share < 0.04 || best < colored * 0.6) return { level: 0, shape: 0, ratio: 0, share };

  const xs = [], ys = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lab[y * w + x] === level) { xs.push(x); ys.push(y); }
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(p * arr.length))];
  const x0 = q(xs, 0.005), x1 = q(xs, 0.995), y0 = q(ys, 0.005), y1 = q(ys, 0.995);
  // Zeilenweise von der ersten bis zur letzten Farbspalte füllen: die Ziffer im Zeichen zählt mit.
  let filled = 0;
  for (let y = y0; y <= y1; y++) {
    let a = -1, b = -1;
    for (let x = x0; x <= x1; x++) if (lab[y * w + x] === level) { if (a < 0) a = x; b = x; }
    if (a >= 0) filled += b - a + 1;
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const ratio = filled / (bw * bh);
  const aspect = bw / bh;
  let shape = 0;
  if (aspect > 0.6 && aspect < 1.65) {
    if (ratio >= 0.9) shape = 3;
    else if (ratio >= 0.66) shape = 2;
    else if (ratio >= 0.36) shape = 1;
  }
  return { level, shape, ratio, aspect, share };
}
