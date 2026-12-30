function method(example, settings, record, random) {
  const { size, birds: initialBirds } = example;
  const { near, tooClose, speed, topSpeed, noise, moves } = settings;

  // Helper: shortest wrapped difference from a to b
  function wrapDiff(a, b) {
    let d = b - a;
    if (d > size / 2) d -= size;
    else if (d < -size / 2) d += size;
    return d;
  }
  // Helper: wrap position into [0, size)
  function wrapPos(x) {
    x = x % size;
    if (x < 0) x += size;
    return x;
  }

  // Initialize bird states from example
  let birds = initialBirds.map(b => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: speed * Math.cos(b.angle),
    vy: speed * Math.sin(b.angle)
  }));

  for (let step = 0; step < moves; step++) {
    // Snapshot of current positions and velocities for simultaneous update
    const currX = birds.map(b => b.x);
    const currY = birds.map(b => b.y);
    const currVx = birds.map(b => b.vx);
    const currVy = birds.map(b => b.vy);

    const newBirds = [];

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

        // Collision avoidance: only neighbors closer than tooClose
        if (dist < tooClose) {
          // vector away: (dx, dy) normalized, weighted by 1/d^2 -> (dx, dy) / d^3
          avoidSumX += dx / (dist * dist * dist);
          avoidSumY += dy / (dist * dist * dist);
        }

        // Velocity matching
        matchSumVx += currVx[j] * w;
        matchSumVy += currVy[j] * w;
        matchW += w;

        // Flock centering: use relative position (dx, dy) as vector to neighbor
        centreSumDx += dx * w;
        centreSumDy += dy * w;
        centreW += w;
      }

      // Compute three requests (unit vectors or zero)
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

      // Total acceleration = sum of three requests (+ optional noise)
      let ax = avoid[0] + match[0] + centre[0];
      let ay = avoid[1] + match[1] + centre[1];
      if (noise > 0) {
        ax += (random() - 0.5) * 2 * noise;
        ay += (random() - 0.5) * 2 * noise;
      }

      // Update velocity
      let nvx = b.vx + ax;
      let nvy = b.vy + ay;
      const spd = Math.hypot(nvx, nvy);
      if (spd > topSpeed) {
        nvx = (nvx / spd) * topSpeed;
        nvy = (nvy / spd) * topSpeed;
      }

      // Update position
      let nx = wrapPos(b.x + nvx);
      let ny = wrapPos(b.y + nvy);

      newBirds.push({
        id: b.id,
        x: nx,
        y: ny,
        vx: nvx,
        vy: nvy,
        avoid,
        match,
        centre
      });
    }

    birds = newBirds;

    // Record move
    const birdsRecord = birds.map(b => ({
      id: b.id,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      avoid: b.avoid,
      match: b.match,
      centre: b.centre
    }));

    // Compute alignment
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

  // Final alignment (same as last move)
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
