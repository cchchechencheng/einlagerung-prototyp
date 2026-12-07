// Kamera: Livebild, Bildausschnitt unter einem Bildschirm-Rahmen, Code lesen.
export class Scanner {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.detector = null;
    this.canvas = document.createElement("canvas");
    this.small = document.createElement("canvas");
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("keine-kamera");
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    this.video.srcObject = this.stream;
    this.video.setAttribute("playsinline", "");
    this.video.muted = true;
    await this.video.play();
    if ("BarcodeDetector" in window && !this.detector) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        if (formats.includes("code_128")) this.detector = new window.BarcodeDetector({ formats: ["code_128", "qr_code"] });
      } catch (e) { this.detector = null; }
    }
  }

  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  get ready() { return !!(this.stream && this.video.videoWidth); }

  // Rechteck in Bildschirmkoordinaten -> Rechteck im Videobild (Video läuft mit object-fit: cover)
  toVideo(r) {
    const v = this.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    const box = v.getBoundingClientRect();
    const scale = Math.max(box.width / vw, box.height / vh);
    const ox = box.left + (box.width - vw * scale) / 2;
    const oy = box.top + (box.height - vh * scale) / 2;
    let x = (r.left - ox) / scale, y = (r.top - oy) / scale;
    let w = r.width / scale, h = r.height / scale;
    if (x < 0) { w += x; x = 0; }
    if (y < 0) { h += y; y = 0; }
    w = Math.min(w, vw - x); h = Math.min(h, vh - y);
    return w > 4 && h > 4 ? { x, y, w, h } : null;
  }

  grab(rect, maxW, canvas) {
    const c = canvas || this.canvas;
    const sc = Math.min(1, maxW / rect.w);
    c.width = Math.max(1, Math.round(rect.w * sc));
    c.height = Math.max(1, Math.round(rect.h * sc));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(this.video, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
    return c;
  }

  async readCode(rect) {
    const c = this.grab(rect, 1000);
    if (this.detector) {
      try { const r = await this.detector.detect(c); if (r && r.length) return r[0].rawValue; } catch (e) { /* weiter mit ZXing */ }
    }
    const Z = window.ZXing;
    if (!Z) return null;
    try {
      const hints = new Map();
      hints.set(Z.DecodeHintType.TRY_HARDER, true);
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.QR_CODE]);
      const reader = new Z.MultiFormatReader();
      reader.setHints(hints);
      const res = reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c))));
      return res ? res.getText() : null;
    } catch (e) { return null; }
  }

  // Standbild vom ganzen Kamerabild als JPEG (data-URL); die längste Seite hat höchstens maxSide Pixel.
  still(maxSide = 1280, quality = 0.82) {
    const v = this.video;
    if (!v.videoWidth) return null;
    const sc = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  }

  pixels(rect, size) {
    const c = this.grab(rect, size || 96, this.small);
    return c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  }
}

// Ein Bild (data-URL oder Datei) auf höchstens maxSide Pixel bringen und als JPEG (data-URL) zurückgeben.
export function verkleinern(quelle, maxSide = 640, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof quelle === "string" ? quelle : URL.createObjectURL(quelle);
    img.onload = () => {
      const sc = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      if (typeof quelle !== "string") URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { if (typeof quelle !== "string") URL.revokeObjectURL(url); reject(new Error("bild")); };
    img.src = url;
  });
}
