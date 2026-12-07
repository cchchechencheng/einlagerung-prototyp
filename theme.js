// Hell ist Standard (wie die Entwürfe). Dunkel nur, wenn man es umschaltet; gemerkt pro Gerät.
const KEY = "einlagerung-theme";
export function theme() { try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch (e) { return "light"; } }
export function applyTheme() { document.documentElement.setAttribute("data-theme", theme()); }
export function toggleTheme() {
  const next = theme() === "dark" ? "light" : "dark";
  try { localStorage.setItem(KEY, next); } catch (e) { /* privat */ }
  applyTheme();
  return next;
}
applyTheme();
