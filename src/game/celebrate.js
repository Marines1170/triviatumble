const COLORS = ["#FF3ED6", "#B8FF2C", "#00F5D4", "#FFE033", "#FF8C1A", "#7C6CFF", "#FF5470", "#4CC9F0", "#FFFFFF", "#FFD166"];

export function launchCelebration(canvas, { spectacular = false } = {}) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const count = spectacular ? 260 : 90;
  const duration = spectacular ? 4200 : 1800;
  const particles = Array.from({ length: count }, (_, i) => ({
    x: window.innerWidth * (0.15 + Math.random() * 0.7),
    y: window.innerHeight * (spectacular ? 0.18 : 0.28) + Math.random() * 40,
    vx: (Math.random() - 0.5) * (spectacular ? 14 : 8),
    vy: -6 - Math.random() * (spectacular ? 12 : 7),
    g: 0.16 + Math.random() * 0.12,
    size: spectacular ? 6 + Math.random() * 9 : 4 + Math.random() * 6,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    color: COLORS[i % COLORS.length],
    shape: i % 3,
  }));
  const started = performance.now();
  let raf = 0;
  const tick = (now) => {
    const t = now - started;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of particles) {
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - t / duration);
      ctx.fillStyle = p.color;
      if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      else if (p.shape === 1) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -p.size / 2);
        ctx.lineTo(p.size / 2, p.size / 2);
        ctx.lineTo(-p.size / 2, p.size / 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    if (t < duration) raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
