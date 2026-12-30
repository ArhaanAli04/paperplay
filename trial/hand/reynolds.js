function method(example, settings, record) {
  const { size } = example;
  const wrap = (value) => ((value % size) + size) % size;
  const apart = (from, to) => wrap(to - from + size / 2) - size / 2;
  const aligned = (birds) => {
    let x = 0;
    let y = 0;
    for (const { vx, vy } of birds) {
      const speed = Math.hypot(vx, vy) || 1;
      x += vx / speed;
      y += vy / speed;
    }
    return Math.round((100 * Math.hypot(x, y)) / birds.length);
  };
  let birds = example.birds.map(({ id, x, y, angle }) => ({
    id,
    x,
    y,
    vx: settings.speed * Math.cos(angle),
    vy: settings.speed * Math.sin(angle),
  }));
  for (let move = 0; move < settings.moves; move++) {
    birds = birds.map((me) => {
      const avoid = [0, 0];
      const match = [0, 0];
      const centre = [0, 0];
      let near = 0;
      for (const other of birds) {
        if (other.id === me.id) continue;
        const dx = apart(me.x, other.x);
        const dy = apart(me.y, other.y);
        const distance = Math.hypot(dx, dy);
        if (distance > settings.near) continue;
        near++;
        match[0] += other.vx - me.vx;
        match[1] += other.vy - me.vy;
        centre[0] += dx;
        centre[1] += dy;
        if (distance < settings.tooClose) {
          avoid[0] -= (0.2 * dx) / (distance * distance);
          avoid[1] -= (0.2 * dy) / (distance * distance);
        }
      }
      if (near > 0) {
        for (const axis of [0, 1]) {
          match[axis] *= 0.3 / near;
          centre[axis] *= 0.05 / near;
        }
      }
      let vx = me.vx + avoid[0] + match[0] + centre[0];
      let vy = me.vy + avoid[1] + match[1] + centre[1];
      const speed = Math.hypot(vx, vy);
      if (speed > settings.topSpeed) {
        vx *= settings.topSpeed / speed;
        vy *= settings.topSpeed / speed;
      }
      return { id: me.id, x: wrap(me.x + vx), y: wrap(me.y + vy), vx, vy, avoid, match, centre };
    });
    record("move", { birds }, aligned(birds));
  }
  const result = { aligned: aligned(birds) };
  record("finish", result, result.aligned);
  return result;
}
