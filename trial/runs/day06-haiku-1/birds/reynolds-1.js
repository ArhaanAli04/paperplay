function method(example, settings, record, random) {
  // Parameters not given in the settings are fixed here as assumptions:
  // maximum acceleration = 10% of topSpeed; rule strengths avoid 1, match 0.5, centre 0.2.
  const size = example.size;
  const near = settings.near;
  const tooClose = settings.tooClose;
  const speed = settings.speed;
  const topSpeed = settings.topSpeed;
  const moves = settings.moves;

  const maxAccel = 0.1 * topSpeed;
  const strength = { avoid: 1, match: 0.5, centre: 0.2 };

  // Wrap a coordinate into [0, size).
  const wrap = (v) => ((v % size) + size) % size;
  // Shortest signed offset on the wrapped square.
  const offset = (d) => d - size * Math.round(d / size);
  // Truncate a vector to magnitude at most m.
  const clampMag = (x, y, m) => {
    const L = Math.hypot(x, y);
    if (L > m && L > 0) {
      return [x * m / L, y * m / L];
    }
    return [x, y];
  };

  // Initial state: velocity is `speed` in the direction of the angle.
  let birds = example.birds.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vx: speed * Math.cos(b.angle),
    vy: speed * Math.sin(b.angle)
  }));

  let aligned = 0;

  for (let t = 0; t < moves; t++) {
    const results = birds.map((bi, i) => {
      // Collect nearby flockmates (decisions use the state before this move).
      const nb = [];
      for (let j = 0; j < birds.length; j++) {
        if (j === i) continue;
        const dx = offset(birds[j].x - bi.x);
        const dy = offset(birds[j].y - bi.y);
        const d = Math.hypot(dx, dy);
        if (d <= near) {
          nb.push({ dx, dy, d, vx: birds[j].vx, vy: birds[j].vy });
        }
      }

      // Rule 1: collision avoidance (highest priority).
      let ax = 0;
      let ay = 0;
      for (const n of nb) {
        if (n.d < tooClose && n.d > 0) {
          const w = (tooClose - n.d) / tooClose;
          ax += (-n.dx / n.d) * w;
          ay += (-n.dy / n.d) * w;
        }
      }
      [ax, ay] = clampMag(ax, ay, 1);
      ax *= strength.avoid;
      ay *= strength.avoid;

      // Rule 2: velocity matching.
      let mx = 0;
      let my = 0;
      if (nb.length > 0) {
        let avx = 0;
        let avy = 0;
        for (const n of nb) {
          avx += n.vx;
          avy += n.vy;
        }
        avx /= nb.length;
        avy /= nb.length;
        [mx, my] = clampMag(avx - bi.vx, avy - bi.vy, 1);
        mx *= strength.match;
        my *= strength.match;
      }

      // Rule 3: flock centering (lowest priority).
      let cx = 0;
      let cy = 0;
      if (nb.length > 0) {
        let sx = 0;
        let sy = 0;
        for (const n of nb) {
          sx += n.dx;
          sy += n.dy;
        }
        sx /= nb.length;
        sy /= nb.length;
        [cx, cy] = clampMag(sx, sy, 1);
        cx *= strength.centre;
        cy *= strength.centre;
      }

      // Combine in priority order under the acceleration budget.
      const requests = [[ax, ay], [mx, my], [cx, cy]];
      let magSum = 0;
      let stopped = false;
      const applied = [];
      for (const r of requests) {
        if (stopped) {
          applied.push([0, 0]);
          continue;
        }
        const m = Math.hypot(r[0], r[1]);
        const before = magSum;
        magSum += m;
        if (magSum <= maxAccel) {
          applied.push([r[0], r[1]]);
        } else {
          const f = m > 0 ? (maxAccel - before) / m : 0;
          applied.push([r[0] * f, r[1] * f]);
          magSum = maxAccel;
          stopped = true;
        }
      }

      const accX = applied[0][0] + applied[1][0] + applied[2][0];
      const accY = applied[0][1] + applied[1][1] + applied[2][1];

      // Apply acceleration, limit speed, move with wrap-around.
      const [nvx, nvy] = clampMag(bi.vx + accX, bi.vy + accY, topSpeed);
      const nx = wrap(bi.x + nvx);
      const ny = wrap(bi.y + nvy);

      return {
        state: { id: bi.id, x: nx, y: ny, vx: nvx, vy: nvy },
        rec: {
          id: bi.id,
          x: nx,
          y: ny,
          vx: nvx,
          vy: nvy,
          avoid: applied[0],
          match: applied[1],
          centre: applied[2]
        }
      };
    });

    birds = results.map((r) => r.state);

    // Alignment: sum of unit direction arrows, normalized and scaled to 0..100.
    let sumC = 0;
    let sumS = 0;
    for (const b of birds) {
      const a = Math.atan2(b.vy, b.vx);
      sumC += Math.cos(a);
      sumS += Math.sin(a);
    }
    const n = birds.length;
    aligned = n > 0 ? Math.round((Math.hypot(sumC, sumS) / n) * 100) : 0;

    record("move", { birds: results.map((r) => r.rec) }, aligned);
  }

  const finishFacts = { aligned: aligned };
  record("finish", finishFacts, aligned);
  return finishFacts;
}
