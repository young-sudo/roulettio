/* Canvas wheel: drawing, colors, and a fair spin animation. */
(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const PALETTE = window.RouletteFx.COLORS;

  // Colors per segment so that no two neighbours (including last↔first) match.
  function segmentColors(n) {
    const colors = [];
    for (let i = 0; i < n; i++) colors.push(PALETTE[i % PALETTE.length]);
    if (n > 1 && colors[n - 1] === colors[0]) {
      colors[n - 1] = PALETTE.find((c) => c !== colors[0] && c !== colors[n - 2]);
    }
    return colors;
  }

  function textColor(hex) {
    const v = parseInt(hex.slice(1), 16);
    const lin = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(v >> 16) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255);
    return L > 0.3 ? "#2B2A28" : "#F2EBDD";
  }

  // Cryptographically random integer in [0, n).
  function randomInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n; // avoid modulo bias
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function randomFloat() {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  class Wheel {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.items = [];
      this.rotation = 0; // radians, clockwise
      this.spinning = false;
      this.onTick = (opts && opts.onTick) || function () {};
      this.resize = this.resize.bind(this);
      window.addEventListener("resize", this.resize);
      this.resize();
      if (document.fonts) document.fonts.ready.then(() => this.draw());
    }

    setItems(items) {
      this.items = items.slice();
      this.colors = segmentColors(this.items.length);
      this.draw();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const size = Math.max(1, Math.round(rect.width * dpr));
      this.canvas.width = size;
      this.canvas.height = size;
      this.draw();
    }

    // Index of the segment currently under the top pointer.
    indexAtPointer() {
      const n = this.items.length;
      if (!n) return -1;
      const seg = TAU / n;
      const a = ((-this.rotation % TAU) + TAU) % TAU;
      return Math.floor(a / seg) % n;
    }

    draw() {
      const c = this.ctx;
      const size = this.canvas.width;
      if (!size) return;
      const r = size / 2;
      c.clearRect(0, 0, size, size);
      const css = getComputedStyle(document.documentElement);
      const bg = css.getPropertyValue("--bg").trim() || "#ffffff";
      const empty = css.getPropertyValue("--wheel-empty").trim() || "#ececec";
      c.save();
      c.translate(r, r);

      const n = this.items.length;
      if (!n) {
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.fillStyle = empty;
        c.fill();
        c.restore();
        return;
      }

      const seg = TAU / n;
      const fontSize = Math.max(11, Math.min(r * 0.085, (r * seg) * 0.42));
      c.font = `500 ${fontSize}px "DM Sans", system-ui, sans-serif`;
      c.textBaseline = "middle";
      c.textAlign = "right";

      for (let i = 0; i < n; i++) {
        // Segment 0 starts at the top (−90°) and goes clockwise.
        const start = this.rotation + i * seg - Math.PI / 2;
        const end = start + seg;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, r, start, end);
        c.closePath();
        c.fillStyle = this.colors[i];
        c.fill();
        if (n > 1) {
          c.strokeStyle = bg;
          c.lineWidth = Math.max(1, r * 0.006);
          c.stroke();
        }

        c.save();
        c.rotate(start + seg / 2);
        c.fillStyle = textColor(this.colors[i]);
        const maxWidth = r * 0.62;
        c.fillText(fit(c, this.items[i], maxWidth), r * 0.9, 0);
        c.restore();
      }

      // Inner ring behind the spin button.
      c.beginPath();
      c.arc(0, 0, r * 0.13, 0, TAU);
      c.fillStyle = bg;
      c.fill();
      c.restore();
    }

    // Spin to a randomly chosen item. Resolves with the winning index.
    spin(reducedMotion) {
      const n = this.items.length;
      if (this.spinning || n < 2) return Promise.resolve(-1);
      this.spinning = true;

      const winner = randomInt(n);
      const seg = TAU / n;
      const offset = 0.12 + randomFloat() * 0.76; // land well inside the segment
      const targetMod = ((TAU - (winner + offset) * seg) % TAU + TAU) % TAU;
      const currentMod = ((this.rotation % TAU) + TAU) % TAU;
      const delta = ((targetMod - currentMod) % TAU + TAU) % TAU;
      const turns = reducedMotion ? 1 : 5 + randomInt(4);
      const from = this.rotation;
      const to = from + turns * TAU + delta;
      const duration = reducedMotion ? 1200 : 4500 + randomInt(1500);

      return new Promise((resolve) => {
        const t0 = performance.now();
        let lastSeg = Math.floor(from / seg);
        const frame = (now) => {
          const t = Math.min(1, (now - t0) / duration);
          this.rotation = from + (to - from) * easeOutCubic(t);
          const s = Math.floor(this.rotation / seg);
          if (s !== lastSeg) { lastSeg = s; this.onTick(); }
          this.draw();
          if (t < 1) {
            requestAnimationFrame(frame);
          } else {
            this.rotation = to % TAU;
            this.spinning = false;
            resolve(winner);
          }
        };
        requestAnimationFrame(frame);
      });
    }
  }

  function fit(c, text, maxWidth) {
    if (c.measureText(text).width <= maxWidth) return text;
    let lo = 0, hi = text.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (c.measureText(text.slice(0, mid) + "…").width <= maxWidth) lo = mid; else hi = mid - 1;
    }
    return text.slice(0, lo) + "…";
  }

  window.RouletteWheel = { Wheel, segmentColors };
})();
