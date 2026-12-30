function method(example, settings, record, random) {
  const { size, birds } = example;
  const { near, speed, noise, moves } = settings;
  const N = birds.length;
  const near2 = near * near;
  const halfSize = size / 2;

  // current state, copy to avoid mutating input
  let currentBirds = birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle }));

  for (let step = 0; step < moves; step++) {
    const newBirds = [];
    // compute new angles and positions for all birds simultaneously
    for (let i = 0; i < N; i++) {
      const bird = currentBirds[i];
      let sumSin = 0;
      let sumCos = 0;
      // find neighbors within radius 'near' (including self)
      for (let j = 0; j < N; j++) {
        const other = currentBirds[j];
        let dx = bird.x - other.x;
        let dy = bird.y - other.y;
        // periodic boundary: minimum image convention
        if (dx > halfSize) dx -= size;
        else if (dx < -halfSize) dx += size;
        if (dy > halfSize) dy -= size;
        else if (dy < -halfSize) dy += size;
        const dist2 = dx * dx + dy * dy;
        if (dist2 <= near2) {
          sumSin += Math.sin(other.angle);
          sumCos += Math.cos(other.angle);
        }
      }
      // average direction of neighbors
      const avgAngle = Math.atan2(sumSin, sumCos);
      // random perturbation uniform in [-noise/2, noise/2)
      const delta = (random() - 0.5) * noise;
      const newAngle = avgAngle + delta;
      // move at constant speed
      let newX = bird.x + speed * Math.cos(newAngle);
      let newY = bird.y + speed * Math.sin(newAngle);
      // wrap position into [0, size)
      newX = newX % size;
      if (newX < 0) newX += size;
      newY = newY % size;
      if (newY < 0) newY += size;
      newBirds.push({ id: bird.id, x: newX, y: newY, angle: newAngle });
    }
    currentBirds = newBirds;

    // compute global order parameter (aligned)
    let sumSinAll = 0, sumCosAll = 0;
    for (const b of currentBirds) {
      sumSinAll += Math.sin(b.angle);
      sumCosAll += Math.cos(b.angle);
    }
    const length = Math.sqrt(sumSinAll * sumSinAll + sumCosAll * sumCosAll);
    const aligned = Math.round((length / N) * 100);

    // record this move
    record("move", { birds: currentBirds.map(b => ({ ...b })) }, aligned);
  }

  // final aligned value (same as last move)
  let sumSinAll = 0, sumCosAll = 0;
  for (const b of currentBirds) {
    sumSinAll += Math.sin(b.angle);
    sumCosAll += Math.cos(b.angle);
  }
  const length = Math.sqrt(sumSinAll * sumSinAll + sumCosAll * sumCosAll);
  const aligned = Math.round((length / N) * 100);

  record("finish", { aligned }, aligned);
  return { aligned };
}
