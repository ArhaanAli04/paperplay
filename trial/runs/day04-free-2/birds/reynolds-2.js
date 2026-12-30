function method(example, settings, record, random) {
  const { size, birds: initialBirds } = example;
  const { near, tooClose, speed, topSpeed, noise, moves } = settings;

  function wrapDiff(a, b) {
    let d = b - a;
    if (d > size / 2) d -= size;
    else if (d < -size / 2) d += size;
    return d;
  }
  function wrapPos(x) {
    x = x % size;
    if (x < 0) x += size;
    return x;
  }

  let birds = initialBirds.map(b => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: speed * Math.cos(b.angle),
    vy: speed * Math.sin(b.angle)
  }));

  for (let step = 0; step < moves; step++) {
    const currX = birds.map(b => b.x);
    const currY = birds.map(b => b.y);
    const currVx = birds.map(b => b.vx);
    const currVy = birds.map(b => b.vy);

    const newBirds = [];
    const birdsRecord = [];

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      let avoidSumX = 0, avoidSumY = 0;
      let matchSumVx = 0, matchSumVy = 0, matchW = 0;
      let centreSumDx = 0, centreSumDy = 0, centreW = 0;

      for (let j = 0; j < birds.length; j++) {
        if (i === j) continue;
        const dx = wrapDiff(b.x, currX[j]);
        const dy = wrapDiff(b.y, currY[j]);
        const dist = Math.hypot(dx, dy);
        if (dist >= near) continue;

        const w = 1 / (dist * dist + 1e-9);

        if (dist < tooClose) {
          avoidSumX += -dx / (dist * dist * dist);
          avoidSumY += -dy / (dist * dist * dist);
        }

        matchSumVx += currVx[j] * w;
        matchSumVy += currVy[j] * w;
        matchW += w;

        centreSumDx += dx * w;
        centreSumDy += dy * w;
        centreW += w;
      }

      let avoid = [0, 0], match = [0, 0], centre = [0, 0];

      const avoidMag = Math.hypot(avoidSumX, avoidSumY);
      if (avoidMag > 0) {
        avoid = [avoidSumX / avoidMag, avoidSumY / avoidMag];
      }

      if (matchW > 0) {
        const avgVx = matchSumVx / matchW;
        const avgVy = matchSumVy / matchW;
        const dvx = avgVx - b.vx;
        const dvy = avgVy - b.vy;
        const mag = Math.hypot(dvx, dvy);
        if (mag > 0) match = [dvx / mag, dvy / mag];
      }

      if (centreW > 0) {
        const avgDx = centreSumDx / centreW;
        const avgDy = centreSumDy / centreW;
        const mag = Math.hypot(avgDx, avgDy);
        if (mag > 0) centre = [avgDx / mag, avgDy / mag];
      }

      let nvx = b.vx + avoid[0] + match[0] + centre[0];
      let nvy = b.vy + avoid[1] + match[1] + centre[1];

      const spd = Math.hypot(nvx, nvy);
      if (spd > topSpeed) {
        nvx = (nvx / spd) * topSpeed;
        nvy = (nvy / spd) * topSpeed;
      }

      const nx = wrapPos(b.x + nvx);
      const ny = wrapPos(b.y + nvy);

      const newBird = {
        id: b.id,
        x: nx,
        y: ny,
        vx: nvx,
        vy: nvy,
        avoid,
        match,
        centre
      };
      newBirds.push(newBird);
      birdsRecord.push(newBird);
    }

    birds = newBirds;

    let sumX = 0, sumY = 0;
    for (const b of birds) {
      const mag = Math.hypot(b.vx, b.vy);
      if (mag > 0) {
        sumX += b.vx / mag;
        sumY += b.vy / mag;
      }
    }
    const aligned = Math.round(100 * Math.hypot(sumX, sumY) / birds.length);
    record("move", { birds: birdsRecord }, aligned);
  }

  let sumX = 0, sumY = 0;
  for (const b of birds) {
    const mag = Math.hypot(b.vx, b.vy);
    if (mag > 0) {
      sumX += b.vx / mag;
      sumY += b.vy / mag;
    }
  }
  const aligned = Math.round(100 * Math.hypot(sumX, sumY) / birds.length);
  record("finish", { aligned }, aligned);
  return { aligned };
}
