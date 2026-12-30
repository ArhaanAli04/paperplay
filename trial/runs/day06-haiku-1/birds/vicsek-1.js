function method(example, settings, record, random) {
  const size = example.size;
  const near = settings.near;
  const speed = settings.speed;
  const noise = settings.noise;
  const moves = settings.moves;

  let birds = example.birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle }));
  const n = birds.length;

  // Order parameter: length of the mean of unit heading vectors, scaled to 0..100, rounded.
  function alignedOf(list) {
    if (n === 0) return 0;
    let sx = 0, sy = 0;
    for (const b of list) {
      sx += Math.cos(b.angle);
      sy += Math.sin(b.angle);
    }
    return Math.round(Math.hypot(sx, sy) / n * 100);
  }

  // Shortest distance along one axis on a wrapped line of length size.
  function gap(a, b) {
    const d = Math.abs(a - b);
    return Math.min(d, size - d);
  }

  let count = alignedOf(birds);

  for (let m = 0; m < moves; m++) {
    // Decide all new headings from the state before this move.
    const newAngles = [];
    for (let i = 0; i < n; i++) {
      const bi = birds[i];
      let sx = 0, sy = 0;
      for (let j = 0; j < n; j++) {
        const bj = birds[j];
        const dx = gap(bi.x, bj.x);
        const dy = gap(bi.y, bj.y);
        if (Math.sqrt(dx * dx + dy * dy) <= near) {
          sx += Math.sin(bj.angle);
          sy += Math.cos(bj.angle);
        }
      }
      const mean = Math.atan2(sx, sy);
      // Note: atan2(sin-sum, cos-sum) gives the mean heading theta with
      // sin = sy-argument mapping handled below.
      const delta = (random() - 0.5) * noise;
      newAngles.push(meanHeading(sx, sy) + delta);
    }

    // Move every bird with its new heading, wrapping into the cell.
    const next = birds.map((b, i) => {
      const a = newAngles[i];
      const nx = ((b.x + speed * Math.cos(a)) % size + size) % size;
      const ny = ((b.y + speed * Math.sin(a)) % size + size) % size;
      return { id: b.id, x: nx, y: ny, angle: a };
    });

    birds = next;
    count = alignedOf(birds);
    record("move", {
      birds: birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle }))
    }, count);
  }

  record("finish", { aligned: count }, count);
  return { aligned: count };

  // Helper: heading from sums of sin (sx) and cos (sy) accumulated above.
  function meanHeading(sinSum, cosSum) {
    return Math.atan2(sinSum, cosSum);
  }
}
