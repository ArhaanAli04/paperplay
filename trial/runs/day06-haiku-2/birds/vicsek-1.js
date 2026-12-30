function method(example, settings, record, random) {
  const L = example.size;
  const near = settings.near;
  const v = settings.speed;
  const eta = settings.noise;
  const moves = settings.moves;

  let birds = example.birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle }));

  // Wrap a coordinate into [0, L)
  const wrap = (p) => {
    let r = p % L;
    if (r < 0) r += L;
    if (r >= L) r = 0;
    return r;
  };

  // Shortest one-axis distance on the periodic square
  const gap = (a, b) => {
    const d = Math.abs(a - b);
    return Math.min(d, L - d);
  };

  // Order parameter as a whole number from 0 to 100
  const alignedOf = (list) => {
    if (list.length === 0) return 0;
    let sx = 0, sy = 0;
    for (const b of list) {
      sx += Math.cos(b.angle);
      sy += Math.sin(b.angle);
    }
    return Math.round(Math.sqrt(sx * sx + sy * sy) / list.length * 100);
  };

  for (let step = 0; step < moves; step++) {
    // Decide all new headings from the old state (simultaneous update)
    const nextAngles = birds.map((bi) => {
      let c = 0, s = 0, cnt = 0;
      for (const bj of birds) {
        const dx = gap(bi.x, bj.x);
        const dy = gap(bi.y, bj.y);
        if (Math.sqrt(dx * dx + dy * dy) <= near) {
          c += Math.cos(bj.angle);
          s += Math.sin(bj.angle);
          cnt++;
        }
      }
      // cnt is at least 1, since the bird itself is always inside its neighbourhood
      const meanC = c / cnt;
      const meanS = s / cnt;
      const meanHeading = Math.atan2(meanS, meanC);
      const dTheta = (random() - 0.5) * eta; // uniform in [-eta/2, eta/2)
      return meanHeading + dTheta;
    });

    // Apply all moves together
    birds = birds.map((b, i) => {
      const a = nextAngles[i];
      return {
        id: b.id,
        x: wrap(b.x + v * Math.cos(a)),
        y: wrap(b.y + v * Math.sin(a)),
        angle: a
      };
    });

    const aligned = alignedOf(birds);
    record("move", { birds: birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle })) }, aligned);
  }

  const finalAligned = alignedOf(birds);
  const facts = { aligned: finalAligned };
  record("finish", facts, finalAligned);
  return facts;
}
