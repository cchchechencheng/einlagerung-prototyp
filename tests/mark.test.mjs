import { analyzeMark } from "../mark.js";
import fs from "fs";
const dir = process.argv[2];
const meta = JSON.parse(fs.readFileSync(dir + "/marks.json"));
let ok = 0; const bad = [];
for (const m of meta) {
  const data = new Uint8ClampedArray(fs.readFileSync(dir + "/" + m.f));
  const r = analyzeMark({ data, width: m.w, height: m.h });
  if (r.level === m.ebene && r.shape === m.pos) ok++; else bad.push(`${m.f} want E${m.ebene}/F${m.pos} got E${r.level}/F${r.shape} ratio ${r.ratio.toFixed(2)} share ${r.share.toFixed(2)}`);
}
console.log("OK", ok, "of", meta.length); bad.slice(0, 12).forEach(b => console.log(b));
