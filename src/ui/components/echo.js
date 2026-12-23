/* The home page's backdrop: fine ink rings that travel out from one point, as a sound does. They bulge under the
   pointer, and a press sends a ripple through them. The drawing pauses in a hidden tab, and stands still for a visitor
   who asked for less motion. */

const SPACING = 21;
const SPEED = 7;
const RIPPLE_LIFE = 1.9;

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

/**
 * Draws on `canvas`. `middle()` gives the point the rings come from, in the canvas's own pixels, and how much wider
 * than high they are: `{ x, y, wide }`. When that point moves, the rings glide after it. `ring()` sends a ripple out
 * from it, and `stop()` ends it all.
 */
export function startEcho(canvas, middle) {
  const context = canvas.getContext("2d");
  if (!context) return { ring() {}, stop() {} };
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = { x: 0, y: 0, on: false };
  const lens = { x: 0, y: 0, strength: 0 };
  const ripples = [];
  const started = performance.now();
  let width = 0;
  let height = 0;
  let ratio = 1;
  let from = null;
  let rgb = "";
  let frame = 0;

  // From the source to the farthest corner, in the rings' own measure.
  const reach = () => Math.hypot(Math.max(from.x, width - from.x) / from.wide, Math.max(from.y, height - from.y));

  function size() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    from = middle();
    rgb = getComputedStyle(canvas).getPropertyValue("--ink-rgb").trim().split(/\s+/).join(", ");
  }

  function draw(now) {
    const seconds = still.matches ? 0 : (now - started) / 1000;
    const drift = seconds * .045;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.beginPath();
    const end = reach() + SPACING;
    for (let radius = seconds * SPEED % SPACING; radius < end; radius += SPACING) {
      if (radius < 8) continue;
      const points = Math.min(220, Math.max(30, Math.round(radius * from.wide / 2.6)));
      const sway = Math.min(17, 1 + radius * .034);
      for (let i = 0; i <= points; i++) {
        const angle = i / points * Math.PI * 2;
        const [across, down] = [Math.cos(angle), Math.sin(angle)];
        const at = radius + sway * noise(across * 1.35 + drift, down * 1.35 + radius * .0032 - drift);
        let x = from.x + across * at * from.wide;
        let y = from.y + down * at;
        if (lens.strength > .01) {
          const [dx, dy] = [x - lens.x, y - lens.y];
          const push = .8 * lens.strength * Math.exp(-(dx * dx + dy * dy) / 8000);
          x += dx * push;
          y += dy * push;
        }
        for (const ripple of ripples) {
          const [dx, dy] = [x - ripple.x, y - ripple.y];
          const far = Math.hypot(dx, dy) || 1;
          const age = (now - ripple.start) / 1000;
          const off = far - age * 520;
          const band = Math.exp(-((off / 48) ** 2)) * Math.max(0, 1 - age / RIPPLE_LIFE);
          if (band < .01) continue;
          const shift = Math.sin(off / 15) * 9 * band / far;
          x += dx * shift;
          y += dy * shift;
        }
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
    }
    // Dark near the source and faint far from it. The page's --ink-rgb colours them.
    const ink = context.createRadialGradient(from.x, from.y, 0, from.x, from.y, end * from.wide);
    for (const [stop, alpha] of [[0, .27], [.3, .17], [.6, .09], [1, .045]]) ink.addColorStop(stop, `rgba(${rgb}, ${alpha})`);
    context.strokeStyle = ink;
    context.lineWidth = 1;
    context.stroke();
  }

  function tick(now) {
    while (ripples.length && now - ripples[0].start > RIPPLE_LIFE * 1000) ripples.shift();
    lens.x += (pointer.x - lens.x) * .14;
    lens.y += (pointer.y - lens.y) * .14;
    lens.strength += ((pointer.on ? 1 : 0) - lens.strength) * .08;
    const to = middle();
    from.x += (to.x - from.x) * .1;
    from.y += (to.y - from.y) * .1;
    draw(now);
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (!from) return; // not on the page yet: the observer below starts it
    if (still.matches) draw(started);
    else frame = requestAnimationFrame(tick);
  }

  function ripple(x, y) {
    if (still.matches) return;
    ripples.push({ x, y, start: performance.now() });
    if (ripples.length > 5) ripples.shift();
  }

  const place = event => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const listening = new AbortController();
  const on = (target, name, listener) => target.addEventListener(name, listener, { passive: true, signal: listening.signal });
  on(window, "pointermove", event => {
    const [x, y] = place(event);
    if (!pointer.on && lens.strength < .05) Object.assign(lens, { x, y });
    Object.assign(pointer, { x, y, on: event.pointerType !== "touch" });
  });
  on(window, "pointerdown", event => ripple(...place(event)));
  on(document.documentElement, "pointerleave", () => { pointer.on = false; });
  on(document, "visibilitychange", wake);
  on(still, "change", wake);
  const sizes = new ResizeObserver(() => {
    size();
    draw(still.matches ? started : performance.now());
    wake();
  });
  sizes.observe(canvas);

  return {
    ring: () => from && ripple(from.x, from.y),
    stop() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      listening.abort();
    },
  };
}
