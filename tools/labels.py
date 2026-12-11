import json, sys
from PIL import Image, ImageDraw, ImageFont
P = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
"221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
"221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
"212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
"231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
"231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
"314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
"112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
"111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
"214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
"114131","311141","411131","211412","211214","211232"]
STOP = "2331112"
assert len(P) == 106 and all(sum(map(int,p)) == 11 for p in P) and len(set(P)) == 106 and sum(map(int,STOP)) == 13
def code128b(s):
    vals = [104] + [ord(c) - 32 for c in s]
    assert all(0 <= v < 95 for v in vals[1:])
    chk = (104 + sum((i+1)*v for i, v in enumerate(vals[1:]))) % 103
    widths = "".join(P[v] for v in vals + [chk]) + STOP
    return widths
def draw_bars(draw, x, y, s, module, height, color=(0,0,0)):
    w = code128b(s); bar = True; cx = x
    for d in w:
        n = int(d) * module
        if bar: draw.rectangle([cx, y, cx + n - 1, y + height - 1], fill=color)
        cx += n; bar = not bar
    return cx - x
def bars_width(s, module): return sum(int(d) for d in code128b(s)) * module
F = "/usr/share/fonts/truetype/dejavu/"
font = lambda size, bold=True: ImageFont.truetype(F + ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"), size)
serif = lambda size: ImageFont.truetype(F + "DejaVuSerif-Bold.ttf", size)
LV = {4:(86,180,233), 3:(224,138,0), 2:(75,42,123), 1:(0,158,115)}
DPI = 300
# Zeichen in drei Fassungen (wie mark.js):
#   "alt"   Form = Fach (Dreieck 1, Kreis 2, Quadrat 3), Ebene als Zahl im Zeichen
#   "zahl"  Form = Ebene (4 Kreis, 3 Dreieck, 2 Quadrat, 1 Raute), Fach als Zahl im Zeichen
#   "rom"   wie "zahl", Fach als römische Zahl (mit Füßchen, sonst sehen I, II, III aus wie Striche)
FORM_FACH = {1: "dreieck", 2: "kreis", 3: "quadrat"}
FORM_EBENE = {4: "kreis", 3: "dreieck", 2: "quadrat", 1: "raute"}
ROM = {1: "I", 2: "II", 3: "III"}
def mark(d, x, y, size, pos, ebene, fassung="alt"):
    col = LV[ebene]
    form = FORM_FACH[pos] if fassung == "alt" else FORM_EBENE[ebene]
    if form == "dreieck": d.polygon([(x + size/2, y), (x + size, y + size), (x, y + size)], fill=col)
    elif form == "kreis": d.ellipse([x, y, x + size, y + size], fill=col)
    elif form == "raute": d.polygon([(x + size/2, y), (x + size, y + size/2), (x + size/2, y + size), (x, y + size/2)], fill=col)
    else: d.rectangle([x + 6, y + 6, x + size - 6, y + size - 6], fill=col)
    txt = (255,255,255) if ebene == 2 else (0,0,0)
    cy = y + size * (0.64 if form == "dreieck" else 0.5)
    text = str(ebene) if fassung == "alt" else ROM[pos] if fassung == "rom" else str(pos)
    gr = 0.30 if len(text) >= 3 else 0.36 if len(text) == 2 else 0.42
    d.text((x + size/2, cy), text, font=(serif if fassung == "rom" else font)(int(size*gr)), fill=txt, anchor="mm")
def page_pallets(pals):
    W, H = 2480, 3508; im = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(im)
    d.text((150, 120), "Palettenetiketten (Testdaten)", font=font(46, False), fill=(90,90,90))
    cellh = (H - 300) // len(pals)
    for i, p in enumerate(pals):
        y0 = 250 + i * cellh
        d.rectangle([150, y0, W - 150, y0 + cellh - 60], outline=(160,160,160), width=4)
        d.text((230, y0 + 60), p["id"], font=font(150), fill="black")
        mod = 7; bw = bars_width(p["barcode"], mod)
        draw_bars(d, (W - bw) // 2, y0 + 330, p["barcode"], mod, cellh - 520)
        d.text((W // 2, y0 + cellh - 150), p["barcode"], font=font(44, False), fill="black", anchor="mm")
    return im
LEGENDE = {
    None: "Version A: nur Platzcode",
    "alt": "Farbe = Ebene (Zahl im Zeichen)   Form = Fach: Dreieck 1, Kreis 2, Quadrat 3",
    "zahl": "Farbe und Form = Ebene: 4 Kreis, 3 Dreieck, 2 Quadrat, 1 Raute   Zahl im Zeichen = Fach",
    "rom": "Farbe und Form = Ebene: 4 Kreis, 3 Dreieck, 2 Quadrat, 1 Raute   Zahl im Zeichen = Fach (I, II, III)",
}
def page_tafel(slots, feld, zeichen="alt"):
    W, H = 3508, 2480; im = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(im)
    d.text((120, 90), f"Gang A  Feld {feld:02d}", font=font(80), fill="black")
    d.text((120, 200), LEGENDE[zeichen], font=font(42, False), fill=(90,90,90))
    ss = [s for s in slots if s["feld"] == feld and s.get("gang", "A") == "A"]
    top, left, gw, gh = 300, 120, (W - 240) // 3, (H - 380) // 4
    for s in ss:
        r = 4 - s["ebene"]; c = s["pos"] - 1
        x0, y0 = left + c * gw, top + r * gh
        d.rectangle([x0 + 10, y0 + 10, x0 + gw - 10, y0 + gh - 10], outline=(228,228,228), width=2)
        d.text((x0 + 40, y0 + 60), s["code"], font=font(72), fill="black")
        if zeichen: mark(d, x0 + gw - 220, y0 + 22, 180, s["pos"], s["ebene"], zeichen)
        mod = 6; bw = bars_width(s["barcode"], mod)
        bx = x0 + (gw - bw) // 2
        draw_bars(d, bx, y0 + 215, s["barcode"], mod, gh - 270)
        d.text((bx + bw // 2, y0 + gh - 32), s["barcode"], font=font(28, False), fill="black", anchor="mm")
    return im
start = json.load(open(sys.argv[1]))
out = sys.argv[2] if len(sys.argv) > 2 else "."
pals = [p for p in start["paletten"] if p["status"] == "erwartet"]
p_pal = page_pallets(pals)
FELDER = (4, 5, 6)
p_a = [page_tafel(start["plaetze"], f, zeichen=None) for f in FELDER]
p_b = [page_tafel(start["plaetze"], f, zeichen="alt") for f in FELDER]
p_c = [page_tafel(start["plaetze"], f, zeichen="zahl") for f in FELDER]
p_d = [page_tafel(start["plaetze"], f, zeichen="rom") for f in FELDER]
p_pal.save(out + "/Palettenetiketten.pdf", resolution=DPI)
p_a[0].save(out + "/Platzcodes-A-nur-Text.pdf", save_all=True, append_images=p_a[1:], resolution=DPI)
p_b[0].save(out + "/Platzcodes-B-Farbe-Form.pdf", save_all=True, append_images=p_b[1:], resolution=DPI)
p_c[0].save(out + "/Platzcodes-C-Form-Ebene-Zahl.pdf", save_all=True, append_images=p_c[1:], resolution=DPI)
p_d[0].save(out + "/Platzcodes-D-Form-Ebene-roemisch.pdf", save_all=True, append_images=p_d[1:], resolution=DPI)
# Beide neuen Fassungen in einer Datei zum Drucken: Seite 1–3 Zahl, Seite 4–6 römisch
p_c[0].save(out + "/Platzcodes-C-und-D.pdf", save_all=True, append_images=p_c[1:] + p_d, resolution=DPI)
# Vorschaubilder: grau (Probe ohne Farbe) und klein in Farbe
for name, seiten in (("a", p_a), ("b", p_b), ("c", p_c), ("d", p_d)):
    for i, pg in enumerate(seiten): pg.convert("L").save(f"{out}/{name}{i}.png"); pg.resize((pg.width//3, pg.height//3)).save(f"{out}/c{name}{i}.png")
print("ok")
