/* Sound + confetti effects. No external assets. */
(function () {
  "use strict";

  // ---------- Sound (Web Audio, synthesized) ----------
  let ctx = null;
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function blip(freq, duration, type, gain, when) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + (when || 0);
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(a.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  const Sound = {
    muted: false,
    unlock() { audio(); }, // call from a user gesture
    tick() {
      if (this.muted) return;
      blip(1800, 0.03, "square", 0.05);
    },
    win() {
      if (this.muted) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, 0.35, "triangle", 0.18, i * 0.09));
    },
  };

  // ---------- Confetti ----------
  const COLORS = ["#C8553D", "#E0A458", "#588B8B", "#2F4858", "#93A87F", "#D98E73", "#6B4E71", "#C9B79C"];

  function burst(canvas, count) {
    const c = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const parts = [];
    for (let i = 0; i < (count || 160); i++) {
      const fromLeft = i % 2 === 0;
      const angle = (fromLeft ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.9;
      const speed = 9 + Math.random() * 9;
      parts.push({
        x: fromLeft ? 0 : w,
        y: h * 0.75,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: COLORS[i % COLORS.length],
      });
    }

    const start = performance.now();
    function frame(now) {
      const elapsed = now - start;
      c.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of parts) {
        p.vy += 0.25;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y < h + 20) alive = true;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.globalAlpha = Math.max(0, 1 - elapsed / 3500);
        c.fillStyle = p.color;
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        c.restore();
      }
      if (alive && elapsed < 3500) requestAnimationFrame(frame);
      else c.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(frame);
  }

  window.RouletteFx = { Sound, burst, COLORS };
})();
