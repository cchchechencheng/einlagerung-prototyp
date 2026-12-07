const pad = (n) => String(n).padStart(2, '0');
const SEP = ';', EOL = '\r\n', HEADER = 'Zeit;Typ;Palette;Platz;Ergebnis;Sekunden_seit_letztem_Schritt';
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtZeit = (ts) => { const d = new Date(ts); return `${localDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const esc = (v) => { if (v === null || v === undefined) return ''; const s = String(v); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function eventsToCsv(events) {
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  const last = new Map();
  const lines = [HEADER];
  for (const e of sorted) {
    const palette = e.palette == null ? '' : String(e.palette);
    let diff = '';
    if (palette !== '') {
      if (last.has(palette)) diff = ((e.ts - last.get(palette)) / 1000).toFixed(1).replace('.', ',');
      last.set(palette, e.ts);
    }
    lines.push([fmtZeit(e.ts), e.typ, palette, e.platz, e.ergebnis, diff].map(esc).join(SEP));
  }
  return '\uFEFF' + lines.join(EOL) + EOL;
}

export function downloadCsv(events, filename) {
  const blob = new Blob([eventsToCsv(events)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `einlagerung-protokoll-${localDate()}.csv`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}