function method(example, settings, record, random) {
  const { size } = example;
  const wrap = (value) => ((value % size) + size) % size;
  const apart = (from, to) => wrap(to - from + size / 2) - size / 2;
  const aligned = (birds) => {
    const x = birds.reduce((sum, bird) => sum + Math.cos(bird.angle), 0);
    const y = birds.reduce((sum, bird) => sum + Math.sin(bird.angle), 0);
    return Math.round((100 * Math.hypot(x, y)) / birds.length);
  };
  let birds = example.birds.map((bird) => ({ ...bird }));
  for (let move = 0; move < settings.moves; move++) {
    birds = birds.map((me) => {
      let x = 0;
      let y = 0;
      for (const other of birds) {
        if (Math.hypot(apart(me.x, other.x), apart(me.y, other.y)) > settings.near) continue;
        x += Math.cos(other.angle);
        y += Math.sin(other.angle);
      }
      return {
        id: me.id,
        x: wrap(me.x + settings.speed * Math.cos(me.angle)),
        y: wrap(me.y + settings.speed * Math.sin(me.angle)),
        angle: Math.atan2(y, x) + (random() - 0.5) * settings.noise,
      };
    });
    record("move", { birds }, aligned(birds));
  }
  const result = { aligned: aligned(birds) };
  record("finish", result, result.aligned);
  return result;
}
