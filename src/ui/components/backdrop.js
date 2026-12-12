/* The cover's backdrop: rows of fine ink lines, like ruled paper, drifting in slow waves. Near the pointer they
   spread apart as if under a magnifying glass, and a click sends a ripple through them. It pauses in hidden
   tabs and draws one still frame for reduced motion. */

const SPACING = 18;
const WIDE = 900;
const STEP = 12;
const RING_LIFE = 1.8;
const epoch = performance.now();

// 2D simplex noise, after Stefan Gustavson's public-domain reference implementation.
const GRADIENTS = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1];
const PERM = new Uint8Array(512);
{
  const order = Array.from({ length: 256 }, (_, index) => index);
  let seed = 7;
  for (let i = 255; i > 0; i--) {
    seed = seed * 16807 % 2147483647;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = order[i & 255];
}
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

function corner(hash, x, y) {
  let t = 0.5 - x * x - y * y;
  if (t <= 0) return 0;
  const g = (hash & 7) * 2;
  t *= t;
  return t * t * (GRADIENTS[g] * x + GRADIENTS[g + 1] * y);
}

function noise(x, y) {
  const skew = (x + y) * F2;
  const i = Math.floor(x + skew);
  const j = Math.floor(y + skew);
  const unskew = (i + j) * G2;
  const x0 = x - i + unskew;
  const y0 = y - j + unskew;
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = 1 - i1;
  const a = i & 255;
  const b = j & 255;
  return 70 * (corner(PERM[a + PERM[b]], x0, y0)
    + corner(PERM[a + i1 + PERM[b + j1]], x0 - i1 + G2, y0 - j1 + G2)
    + corner(PERM[a + 1 + PERM[b + 1]], x0 - 1 + 2 * G2, y0 - 1 + 2 * G2));
}

const smooth = (from, to, value) => {
  const k = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

// The lines stay faint and nearly straight where the headline sits and grow darker and wavier towards the card.
function field(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return null;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let wide = true;
  let ink = "rgba(29, 27, 22, 0.15)";
  return {
    resize() {
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = canvas.clientWidth;
      const nextHeight = canvas.clientHeight;
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      wide = width >= WIDE;
      // The lines take the page's --ink-rgb, so a colour theme recolours them too.
      const rgb = getComputedStyle(canvas).getPropertyValue("--ink-rgb").trim().split(/\s+/).join(", ") || "29, 27, 22";
      ink = wide ? context.createLinearGradient(0, 0, width, 0) : context.createLinearGradient(0, 0, 0, height);
      for (const [stop, alpha] of [[0, 0.05], [0.32, 0.07], [0.72, 0.19], [1, 0.21]]) {
        ink.addColorStop(stop, "rgba(" + rgb + ", " + alpha + ")");
      }
    },
    draw(seconds, lens, rings) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const t = seconds * 0.05;
      const now = performance.now();
      const waves = rings.map(ring => ({ x: ring.x * width, y: ring.y * height, age: (now - ring.start) / 1000 }));
      const lensX = lens.x * width;
      const lensY = lens.y * height;
      context.beginPath();
      for (let base = -2 * SPACING; base < height + 2 * SPACING; base += SPACING) {
        const row = smooth(0.2, 0.75, base / height);
        for (let x = -STEP; x <= width + STEP; x += STEP) {
          const swell = wide ? smooth(0.1, 0.72, x / width) : row;
          let y = base + (7 + 21 * swell) * noise(x * 0.0014 + t, base * 0.0021 - t * 0.7)
            + (1.5 + 3.5 * swell) * noise(x * 0.0045 - t * 1.3, base * 0.004 + t);
          if (lens.strength > 0.01) {
            const dx = x - lensX;
            const dy = y - lensY;
            y += dy * 0.9 * lens.strength * Math.exp(-(dx * dx + dy * dy) / 9000);
          }
          for (const wave of waves) {
            const reach = Math.hypot(x - wave.x, base - wave.y) - wave.age * 480;
            const band = Math.exp(-((reach / 46) ** 2)) * Math.max(0, 1 - wave.age / RING_LIFE);
            if (band > 0.01) y += Math.sin(reach / 15) * 9 * band;
          }
          if (x === -STEP) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
      }
      context.lineWidth = 1;
      context.strokeStyle = ink;
      context.stroke();
    },
  };
}

export function startBackdrop(root, canvas) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lines = field(canvas);
  if (!lines) return () => {};
  const target = { x: 0.7, y: 0.5, active: false };
  const lens = { x: 0.7, y: 0.5, strength: 0 };
  const rings = [];
  let frame = 0;
  let running = false;

  const paint = moving => {
    const now = performance.now();
    while (rings.length && now - rings[0].start > RING_LIFE * 1000) rings.shift();
    const ease = moving ? 0.12 : 1;
    lens.x += (target.x - lens.x) * ease;
    lens.y += (target.y - lens.y) * ease;
    lens.strength += ((target.active && moving ? 1 : 0) - lens.strength) * (moving ? 0.08 : 1);
    lines.draw(moving ? (now - epoch) / 1000 : 0, lens, rings);
  };
  const tick = () => {
    paint(true);
    if (running) frame = requestAnimationFrame(tick);
  };
  const pause = () => {
    running = false;
    cancelAnimationFrame(frame);
  };
  const sync = () => {
    if (document.hidden) {
      pause();
    } else if (motion.matches) {
      pause();
      paint(false);
    } else if (!running) {
      running = true;
      frame = requestAnimationFrame(tick);
    }
  };
  const resize = () => {
    lines.resize();
    paint(running);
  };
  const move = event => {
    target.x = event.clientX / window.innerWidth;
    target.y = event.clientY / window.innerHeight;
    target.active = event.pointerType !== "touch";
  };
  const leave = () => {
    target.active = false;
  };
  const press = event => {
    if (motion.matches) return;
    rings.push({ x: event.clientX / window.innerWidth, y: event.clientY / window.innerHeight, start: performance.now() });
    if (rings.length > 5) rings.shift();
  };

  const sizes = new ResizeObserver(resize);
  sizes.observe(root);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", press, { passive: true });
  window.addEventListener("blur", leave);
  document.documentElement.addEventListener("pointerleave", leave);
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  sync();

  return () => {
    pause();
    sizes.disconnect();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("blur", leave);
    document.documentElement.removeEventListener("pointerleave", leave);
    document.removeEventListener("visibilitychange", sync);
    motion.removeEventListener("change", sync);
  };
}
