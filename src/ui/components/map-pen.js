/* The shapes of the AI map, drawn on a canvas: robots' heads as in figures.js, their names and answers, the arrows
   between them, and the clearing that a pair of them stands in. */

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const mix = (a, b, t) => a + (b - a) * t;

/** A pen for `context` in the page's colours: `ink` as "r g b", `red`, the ground's `surface`, and the `font` family. */
export function mapPen(context, { ink, red, surface, font }) {
  const tint = alpha => `rgb(${ink} / ${alpha})`;

  function lines(ends, color, weight) {
    context.strokeStyle = color;
    context.lineWidth = weight;
    context.lineCap = "round";
    context.beginPath();
    for (const [from, to] of ends) {
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
    }
    context.stroke();
  }

  function dot({ x, y }, radius, { fill, stroke }) {
    context.beginPath();
    context.arc(x, y, radius, 0, 7);
    context.fillStyle = fill;
    context.fill();
    if (!stroke) return;
    context.lineWidth = 1.3;
    context.strokeStyle = stroke;
    context.stroke();
  }

  // A robot's head around a point, `half` its width. The large ones get the details that would blur on small ones.
  function robot({ x, y }, half, { fill = surface, line = tint(1), eye = line, dashed = false } = {}) {
    const tall = half * .75;
    const pen = clamp(half * .1, 1.1, 3.2);
    const detail = half > 11;
    const box = (left, top, wide, high, radius) => {
      context.beginPath();
      context.roundRect(left, top, wide, high, radius);
      context.fill();
      context.stroke();
    };
    lines([[{ x, y: y - tall }, { x, y: y - tall - half * .34 }]], line, pen);
    dot({ x, y: y - tall - half * .46 }, Math.max(1, half * .14), { fill: line });
    context.fillStyle = fill;
    if (dashed) context.setLineDash([half * .22, half * .2]);
    if (detail) for (const side of [-1, 1]) box(x + side * half * 1.02 - half * .16, y - tall * .36, half * .32, tall * .78, half * .13);
    box(x - half, y - tall, half * 2, tall * 2, half * .54);
    context.setLineDash([]);
    for (const side of [-1, 1]) dot({ x: x + side * half * .38, y: y - half * .06 }, Math.max(.8, half * .15), { fill: eye });
    if (detail) lines([[{ x: x - half * .24, y: y + half * .38 }, { x: x + half * .24, y: y + half * .38 }]], eye, pen * .85);
  }

  // A name centred on a point, cut to `widest` px and kept inside a canvas `width` px wide. With `taken`, the boxes of
  // the names set so far, a name that would run into one of them is left out. Says whether there was room.
  function name(text, { x, y }, width, { size = 12, color = tint(1), widest = 190, taken } = {}) {
    context.font = `700 ${size}px ${font}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    let shown = text;
    while (shown.length > 3 && context.measureText(shown).width > widest) shown = shown.slice(0, -2).trimEnd() + "…";
    const half = context.measureText(shown).width / 2;
    const middle = clamp(x, half + 10, Math.max(half + 10, width - half - 10));
    if (taken?.some(box => Math.abs(box.x - middle) < box.half + half + 8 && Math.abs(box.y - y) < (box.size + size) * .6)) return false;
    taken?.push({ x: middle, y, half, size });
    context.lineWidth = 5;
    context.lineJoin = "round";
    context.strokeStyle = surface;
    context.strokeText(shown, middle, y);
    context.fillStyle = color;
    context.fillText(shown, middle, y);
    return true;
  }

  // The answer a robot gives: a tick in a bubble beside its antenna, on the `side` -1 or 1. The answer of a "source" is
  // red, one that may be a "copy" is hollow, and any other is an answer of its "own". It grows from 0 to 1.
  function answer({ x, y }, half, side, role, grown) {
    if (grown <= 0) return;
    const [wide, high] = [half * .92, half * .74];
    const copy = role === "copy";
    const fill = role === "source" ? red : copy ? surface : tint(1);
    context.save();
    context.translate(x + side * half * 1.32, y - half * 1.5);
    context.scale(grown, grown);
    context.lineJoin = "round";
    context.fillStyle = fill;
    context.strokeStyle = copy ? tint(.55) : fill;
    context.lineWidth = 2;
    if (copy) context.setLineDash([4, 3.4]);
    context.beginPath();
    context.roundRect(-wide * .72, -high * .7, wide * 1.44, high * 1.4, high * .5);
    context.fill();
    context.stroke();
    context.setLineDash([]);
    if (!copy) {
      context.beginPath();
      context.moveTo(-side * wide * .5, high * .52);
      context.lineTo(-side * wide * .82, high * 1.02);
      context.lineTo(-side * wide * .12, high * .66);
      context.fill();
    }
    context.strokeStyle = copy ? tint(.55) : surface;
    context.lineWidth = Math.max(2.4, half * .11);
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-wide * .3, 0);
    context.lineTo(-wide * .08, high * .24);
    context.lineTo(wide * .34, -high * .26);
    context.stroke();
    context.restore();
  }

  // Red arrows along `stops`, points with the `half` width of the head there, up to `drawn` of the whole way.
  // With `both`, each arrow points both ways.
  function arrows(stops, drawn, both) {
    const hops = stops.slice(1).map((end, index) => {
      const from = stops[index];
      const distance = Math.hypot(end.x - from.x, end.y - from.y) || 1;
      const [ux, uy] = [(end.x - from.x) / distance, (end.y - from.y) / distance];
      // Heads are wider than they are high, so an arrow stops sooner beside one than above it.
      const clear = half => Math.min(half * 1.3 / Math.max(.001, Math.abs(ux)), half * 1.05 / Math.max(.001, Math.abs(uy))) + 7;
      const [start, stop] = [from, end].map(({ half }) => Math.min(clear(half), distance * .4));
      return { x: from.x + ux * start, y: from.y + uy * start, ux, uy, length: distance - start - stop };
    });
    context.strokeStyle = red;
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    const tip = (x, y, ux, uy, size = 9) => {
      context.beginPath();
      context.moveTo(x - (ux + uy * .8) * size, y - (uy - ux * .8) * size);
      context.lineTo(x, y);
      context.lineTo(x - (ux - uy * .8) * size, y - (uy + ux * .8) * size);
      context.stroke();
    };
    let left = drawn * hops.reduce((sum, hop) => sum + hop.length, 0);
    for (const { x, y, ux, uy, length } of hops) {
      if (left <= 0) return;
      const gone = Math.min(left, length);
      const end = { x: x + ux * gone, y: y + uy * gone };
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(end.x, end.y);
      context.stroke();
      if (gone > length - .5) {
        tip(end.x, end.y, ux, uy);
        if (both) tip(x, y, -ux, -uy);
      }
      left -= length;
    }
  }

  // Wipes out what was drawn around a point, softly towards the edge, by a share from 0 to 1.
  function clearing({ x, y }, wide, high, share) {
    if (share <= 0) return;
    context.save();
    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = share;
    context.translate(x, y);
    context.scale(1, high / wide);
    const soft = context.createRadialGradient(0, 0, wide * .5, 0, 0, wide);
    soft.addColorStop(0, "#000");
    soft.addColorStop(1, "transparent");
    context.fillStyle = soft;
    context.fillRect(-wide, -wide, wide * 2, wide * 2);
    context.restore();
  }

  return { tint, red, surface, lines, dot, robot, name, answer, arrows, clearing };
}
