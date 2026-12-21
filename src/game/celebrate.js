const COLORS = ["#FF4D6D", "#FFD23F", "#3DDC97", "#4CC9F0", "#B388FF", "#FF9F1C", "#FFFFFF", "#F72585", "#7FE0EC", "#B8FF2C", "#FF3ED6"];

export const CELEBRATION_PROFILE = {
  spectacularDurationMs: 5200,
  clearDurationMs: 3600,
  confettiLifeSeconds: { min: 3.4, max: 5.2 },
};

function spawnCannon(particles, originX, originY, count, cell, spectacular) {
  for (let i = 0; i < count; i += 1) {
    const inward = originX < window.innerWidth / 2 ? 1 : -1;
    const up = cell * ((spectacular ? 6.5 : 5.2) + Math.random() * 4);
    const side = cell * (1.6 + Math.random() * 3.2);
    particles.push({
      x: originX,
      y: originY,
      vx: inward * side + (Math.random() - 0.5) * cell,
      vy: -up,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      flip: Math.random() * Math.PI * 2,
      vf: 6 + Math.random() * 10,
      w: cell * (0.26 + Math.random() * 0.18),
      h: cell * (0.48 + Math.random() * 0.28),
      life: 0,
      max: 3.4 + Math.random() * 1.8,
      delay: Math.random() * 0.18,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      sway: 5 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      grav: 180 + Math.random() * 90,
    });
  }
}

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

  const particles = [];
  const cell = Math.max(22, Math.min(36, window.innerWidth / 12));
  const cannons = spectacular ? 92 : 48;
  spawnCannon(particles, window.innerWidth * 0.08, window.innerHeight * 0.92, cannons, cell, spectacular);
  spawnCannon(particles, window.innerWidth * 0.92, window.innerHeight * 0.92, cannons, cell, spectacular);
  if (spectacular) {
    spawnCannon(particles, window.innerWidth * 0.5, window.innerHeight * 0.86, 56, cell, true);
  }

  const duration = spectacular ? CELEBRATION_PROFILE.spectacularDurationMs : CELEBRATION_PROFILE.clearDurationMs;
  const started = performance.now();
  let raf = 0;
  let last = started;

  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now - started;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of particles) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += p.grav * dt;
      p.vx *= 0.35 ** dt;
      p.x += (p.vx + Math.sin(p.life * p.sway + p.phase) * 70) * dt;
      p.y += p.vy * dt + (p.vy > 0 ? Math.sin(p.life * p.sway * 0.7 + p.phase) * 18 * dt : 0);
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      const fadeT = p.life / p.max;
      const flip = Math.cos(p.flip);
      ctx.save();
      ctx.globalAlpha = fadeT < 0.8 ? 1 : 1 - (fadeT - 0.8) / 0.2;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(Math.abs(flip) < 0.08 ? 0.08 * Math.sign(flip || 1) : flip, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      if (flip < 0) {
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (t < duration) raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
