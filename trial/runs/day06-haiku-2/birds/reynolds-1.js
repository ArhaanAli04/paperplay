function method(example, settings, record, random) {
  const size = example.size;
  const near = settings.near;
  const tooClose = settings.tooClose;
  const speed = settings.speed;
  const topSpeed = settings.topSpeed;
  const moves = settings.moves;

  // Per-bird maximum acceleration is not given in the settings; a unit limit is assumed.
  const MAX_ACCEL = 1;
  const half = size / 2;

  // Shortest signed offset on the wrapped square.
  function wrapOffset(d) {
    if (d > half) d -= size;
    else if (d < -half) d += size;
    return d;
  }

  // Position kept in [0, size).
  function wrapPos(p) {
    let r = p % size;
    if (r < 0) r += size;
    if (r >= size) r -= size;
    return r;
  }

  // Truncate a vector to the given maximum magnitude, keeping its direction.
  function truncate(vx, vy, max) {
    const m = Math.hypot(vx, vy);
    if (m > max && m > 0) {
      const k = max / m;
      return [vx * k, vy * k];
    }
    return [vx, vy];
  }

  function alignedOf(list) {
    const n = list.length;
    if (n === 0) return 0;
    let sx = 0;
    let sy = 0;
    for (const b of list) {
      const a = Math.atan2(b.vy, b.vx);
      sx += Math.cos(a);
      sy += Math.sin(a);
    }
    return Math.round((Math.hypot(sx, sy) / n) * 100);
  }

  // Initial state: velocity (displacement per move) from speed and angle.
  let birds = example.birds.map(b => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: speed * Math.cos(b.angle),
    vy: speed * Math.sin(b.angle)
  }));

  let count = alignedOf(birds);

  for (let t = 0; t < moves; t++) {
    const n = birds.length;
    const decided = [];

    for (let i = 0; i < n; i++) {
      const me = birds[i];
      let k = 0;
      let cSumX = 0, cSumY = 0;
      let vSumX = 0, vSumY = 0;
      let avoidX = 0, avoidY = 0;

      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const other = birds[j];
        const dx = wrapOffset(other.x - me.x);
        const dy = wrapOffset(other.y - me.y);
        const d = Math.hypot(dx, dy);
        if (d > near) continue;
        k++;
        cSumX += dx;
        cSumY += dy;
        vSumX += other.vx;
        vSumY += other.vy;
        if (d < tooClose && d > 0) {
          const w = (tooClose - d) / tooClose;
          avoidX -= (dx / d) * w;
          avoidY -= (dy / d) * w;
        }
      }

      // Rule 1: collision avoidance (priority 1).
      const avoidReq = truncate(avoidX, avoidY, 1);

      // Rule 2: velocity matching (priority 2).
      let matchReq = [0, 0];
      if (k > 0) {
        matchReq = truncate(vSumX / k - me.vx, vSumY / k - me.vy, 1);
      }

      // Rule 3: flock centering (priority 3).
      let centreReq = [0, 0];
      if (k > 0) {
        centreReq = truncate(cSumX / k, cSumY / k, 1);
      }

      // Prioritized allocation.
      const reqs = [avoidReq, matchReq, centreReq];
      let total = 0;
      let accX = 0, accY = 0;
      const applied = reqs.map(r => {
        const m = Math.hypot(r[0], r[1]);
        const rem = MAX_ACCEL - total;
        if (m === 0 || rem <= 0) return [0, 0];
        let s = 1;
        let trimmed = false;
        if (m > rem) {
          s = rem / m;
          trimmed = true;
        }
        const a = [r[0] * s, r[1] * s];
        accX += a[0];
        accY += a[1];
        total = trimmed ? MAX_ACCEL : total + m;
        return a;
      });

      // Apply acceleration, then limit speed to topSpeed.
      let nvx = me.vx + accX;
      let nvy = me.vy + accY;
      const sp = Math.hypot(nvx, nvy);
      if (sp > topSpeed && sp > 0) {
        const k2 = topSpeed / sp;
        nvx *= k2;
        nvy *= k2;
      }

      decided.push({
        id: me.id,
        x: wrapPos(me.x + nvx),
        y: wrapPos(me.y + nvy),
        vx: nvx,
        vy: nvy,
        avoid: applied[0],
        match: applied[1],
        centre: applied[2]
      });
    }

    // All birds moved at the same time.
    birds = decided.map(d => ({ id: d.id, x: d.x, y: d.y, vx: d.vx, vy: d.vy }));
    count = alignedOf(birds);

    const moveBirds = decided.map(d => ({
      id: d.id,
      x: d.x,
      y: d.y,
      vx: d.vx,
      vy: d.vy,
      avoid: d.avoid,
      match: d.match,
      centre: d.centre
    }));
    record("move", { birds: moveBirds }, count);
  }

  const facts = { aligned: count };
  record("finish", facts, count);
  return facts;
}
