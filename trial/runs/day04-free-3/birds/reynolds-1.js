function method(example, settings, record, random) {
  const size = example.size;
  const birds = example.birds.map(b => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: settings.speed * Math.cos(b.angle),
    vy: settings.speed * Math.sin(b.angle)
  })).sort((a, b) => a.id - b.id);

  const numBirds = birds.length;
  const near = settings.near;
  const tooClose = settings.tooClose;
  const topSpeed = settings.topSpeed;
  const maxAccel = topSpeed; // maximum acceleration per step

  function wrapDiff(a, b) {
    let diff = a - b;
    const half = size / 2;
    if (diff > half) diff -= size;
    else if (diff < -half) diff += size;
    return diff;
  }

  function vecMag(v) {
    return Math.sqrt(v[0] * v[0] + v[1] * v[1]);
  }

  function truncateVec(v) {
    const mag = vecMag(v);
    if (mag > 1) return [v[0] / mag, v[1] / mag];
    return v;
  }

  for (let move = 0; move < settings.moves; move++) {
    const newBirds = [];
    const avoidVecs = [];
    const matchVecs = [];
    const centreVecs = [];

    for (let i = 0; i < numBirds; i++) {
      const bird = birds[i];
      let avoidReq = [0, 0];
      let matchReq = [0, 0];
      let centreReq = [0, 0];

      const neighborsNear = [];
      const neighborsClose = [];

      for (let j = 0; j < numBirds; j++) {
        if (i === j) continue;
        const other = birds[j];
        const dx = wrapDiff(other.x, bird.x);
        const dy = wrapDiff(other.y, bird.y);
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < near) {
          neighborsNear.push({ dx, dy, dist, vx: other.vx, vy: other.vy });
        }
        if (dist < tooClose) {
          neighborsClose.push({ dx, dy, dist });
        }
      }

      // Collision Avoidance
      for (const n of neighborsClose) {
        if (n.dist === 0) continue;
        const weight = 1 / (n.dist * n.dist);
        avoidReq[0] += -n.dx * weight;
        avoidReq[1] += -n.dy * weight;
      }

      // Velocity Matching
      if (neighborsNear.length > 0) {
        let avgVx = 0, avgVy = 0;
        for (const n of neighborsNear) {
          avgVx += n.vx;
          avgVy += n.vy;
        }
        avgVx /= neighborsNear.length;
        avgVy /= neighborsNear.length;
        matchReq[0] = avgVx - bird.vx;
        matchReq[1] = avgVy - bird.vy;
      }

      // Flock Centering
      if (neighborsNear.length > 0) {
        let avgDx = 0, avgDy = 0;
        for (const n of neighborsNear) {
          avgDx += n.dx;
          avgDy += n.dy;
        }
        avgDx /= neighborsNear.length;
        avgDy /= neighborsNear.length;
        centreReq[0] = avgDx;
        centreReq[1] = avgDy;
      }

      // Truncate each request to magnitude <= 1
      avoidReq = truncateVec(avoidReq);
      matchReq = truncateVec(matchReq);
      centreReq = truncateVec(centreReq);

      // Priority arbitration
      const requests = [avoidReq, matchReq, centreReq];
      const added = [[0, 0], [0, 0], [0, 0]];
      let accum = [0, 0];
      let accumMag = 0;
      for (let k = 0; k < 3; k++) {
        const req = requests[k];
        const reqMag = vecMag(req);
        if (accumMag + reqMag > maxAccel) {
          const scale = (maxAccel - accumMag) / reqMag;
          added[k][0] = req[0] * scale;
          added[k][1] = req[1] * scale;
          accum[0] += added[k][0];
          accum[1] += added[k][1];
          break;
        } else {
          added[k][0] = req[0];
          added[k][1] = req[1];
          accum[0] += req[0];
          accum[1] += req[1];
          accumMag += reqMag;
        }
      }

      // Apply acceleration
      let newVx = bird.vx + accum[0];
      let newVy = bird.vy + accum[1];
      const speed = Math.sqrt(newVx * newVx + newVy * newVy);
      if (speed > topSpeed) {
        newVx = newVx * topSpeed / speed;
        newVy = newVy * topSpeed / speed;
      }

      // Update position with wrapping
      let newX = bird.x + newVx;
      let newY = bird.y + newVy;
      newX = ((newX % size) + size) % size;
      newY = ((newY % size) + size) % size;

      newBirds.push({ id: bird.id, x: newX, y: newY, vx: newVx, vy: newVy });
      avoidVecs.push(added[0]);
      matchVecs.push(added[1]);
      centreVecs.push(added[2]);
    }

    // Commit new state
    for (let i = 0; i < numBirds; i++) {
      birds[i].x = newBirds[i].x;
      birds[i].y = newBirds[i].y;
      birds[i].vx = newBirds[i].vx;
      birds[i].vy = newBirds[i].vy;
    }

    // Compute alignment
    let sumDirX = 0, sumDirY = 0;
    for (const bird of birds) {
      const sp = Math.sqrt(bird.vx * bird.vx + bird.vy * bird.vy);
      if (sp > 0) {
        sumDirX += bird.vx / sp;
        sumDirY += bird.vy / sp;
      }
    }
    const alignedMag = Math.sqrt(sumDirX * sumDirX + sumDirY * sumDirY);
    const aligned = Math.round((alignedMag / numBirds) * 100);

    // Record move
    const birdsForRecord = birds.map((bird, idx) => ({
      id: bird.id,
      x: bird.x,
      y: bird.y,
      vx: bird.vx,
      vy: bird.vy,
      avoid: avoidVecs[idx],
      match: matchVecs[idx],
      centre: centreVecs[idx]
    }));
    record("move", { birds: birdsForRecord }, aligned);
  }

  // Final alignment (same as last move)
  let sumDirX = 0, sumDirY = 0;
  for (const bird of birds) {
    const sp = Math.sqrt(bird.vx * bird.vx + bird.vy * bird.vy);
    if (sp > 0) {
      sumDirX += bird.vx / sp;
      sumDirY += bird.vy / sp;
    }
  }
  const alignedMag = Math.sqrt(sumDirX * sumDirX + sumDirY * sumDirY);
  const finalAligned = Math.round((alignedMag / numBirds) * 100);

  record("finish", { aligned: finalAligned }, finalAligned);
  return { aligned: finalAligned };
}
