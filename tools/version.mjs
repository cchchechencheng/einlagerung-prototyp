// Vor jedem Push ausführen:  bun tools/version.mjs
// Hängt an alle eigenen Dateien ?v=<Zeitstempel>, damit Browser nach einem Update nicht die alte
// Fassung aus dem Cache nehmen (GitHub Pages lässt Dateien 10 Minuten cachen).
// Die JS-Dateien selbst bleiben unverändert: die Umleitung steht in einer Import-Map in den HTML-Seiten.
import fs from "fs";

const d = new Date();
const v = [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, "0")).join("");
const modules = ["app.js", "wms.js", "store.js", "daten.js", "camera.js", "mark.js", "export.js", "planner.js", "theme.js"];
const map = { imports: Object.fromEntries(modules.map(m => ["./" + m, "./" + m + "?v=" + v])) };
const mapTag = `<script type="importmap" id="versionen">${JSON.stringify(map)}</script>`;

for (const page of ["index.html", "wms.html"]) {
  let html = fs.readFileSync(page, "utf8");
  html = html.replace(/<script type="importmap" id="versionen">.*?<\/script>\n?/s, "");
  // Import-Map muss vor dem ersten Modul-Script stehen
  html = html.replace(/(<script type="module")/, mapTag + "\n$1");
  html = html.replace(/(src|href)="((?:app|wms)\.js|style\.css|wms\.css)(\?v=\d+)?"/g, `$1="$2?v=${v}"`);
  fs.writeFileSync(page, html);
}
console.log("Version", v);
