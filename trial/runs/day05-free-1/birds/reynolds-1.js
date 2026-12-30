function method(example, settings, record, random) {
    const {size, birds: initialBirds} = example;
    const {near, tooClose, speed, topSpeed, noise, moves} = settings;

    // Helper for wrapped difference in a toroidal space
    function wrapDiff(a, b) {
        let diff = b - a;
        if (diff > size / 2) diff -= size;
        else if (diff < -size / 2) diff += size;
        return diff;
    }

    // Initialize birds with velocity from angle and speed
    let birds = initialBirds.map(b => ({
        id: b.id,
        x: b.x,
        y: b.y,
        vx: speed * Math.cos(b.angle),
        vy: speed * Math.sin(b.angle)
    }));

    // Preserve the original order for recording
    const idOrder = initialBirds.map(b => b.id);

    // Maximum acceleration as a fraction of topSpeed (paper: fraction of max speed)
    const maxAccel = topSpeed * 0.3;

    for (let step = 0; step < moves; step++) {
        // Compute raw acceleration requests for each bird
        const rawRequests = birds.map(bird => {
            let avoidX = 0, avoidY = 0;
            let matchSumVx = 0, matchSumVy = 0, matchWeightSum = 0;
            let centerSumX = 0, centerSumY = 0, centerWeightSum = 0;

            for (const other of birds) {
                if (other.id === bird.id) continue;
                const dx = wrapDiff(bird.x, other.x);
                const dy = wrapDiff(bird.y, other.y);
                const dist = Math.hypot(dx, dy);
                if (dist < near && dist > 0) {
                    const weight = 1 / (dist * dist); // inverse square falloff

                    // Velocity matching (uses velocities)
                    matchSumVx += weight * other.vx;
                    matchSumVy += weight * other.vy;
                    matchWeightSum += weight;

                    // Flock centering (uses relative positions)
                    centerSumX += weight * dx;
                    centerSumY += weight * dy;
                    centerWeightSum += weight;

                    // Collision avoidance (only if too close)
                    if (dist < tooClose) {
                        avoidX += weight * (-dx);
                        avoidY += weight * (-dy);
                    }
                }
            }

            // Matching request: toward average neighbor velocity
            let matchRawX = 0, matchRawY = 0;
            if (matchWeightSum > 0) {
                const avgVx = matchSumVx / matchWeightSum;
                const avgVy = matchSumVy / matchWeightSum;
                matchRawX = avgVx - bird.vx;
                matchRawY = avgVy - bird.vy;
            }

            // Centering request: toward centroid of neighbors
            let centreRawX = 0, centreRawY = 0;
            if (centerWeightSum > 0) {
                centreRawX = centerSumX / centerWeightSum;
                centreRawY = centerSumY / centerWeightSum;
            }

            // Avoidance request: already summed
            let avoidRawX = avoidX, avoidRawY = avoidY;

            // Truncate each request to unit magnitude (paper: "truncated to unit magnitude or less")
            function truncate(x, y) {
                const mag = Math.hypot(x, y);
                if (mag > 1) return {x: x / mag, y: y / mag};
                return {x, y};
            }

            return {
                avoidRaw: truncate(avoidRawX, avoidRawY),
                matchRaw: truncate(matchRawX, matchRawY),
                centreRaw: truncate(centreRawX, centreRawY)
            };
        });

        // Prioritized acceleration allocation and state update
        const newBirds = [];
        for (let i = 0; i < birds.length; i++) {
            const bird = birds[i];
            const {avoidRaw, matchRaw, centreRaw} = rawRequests[i];

            let totalAccX = 0, totalAccY = 0;
            let totalMag = 0;
            const allocated = {avoid: {x: 0, y: 0}, match: {x: 0, y: 0}, centre: {x: 0, y: 0}};

            const requests = [
                {vec: avoidRaw, key: 'avoid'},
                {vec: matchRaw, key: 'match'},
                {vec: centreRaw, key: 'centre'}
            ];

            for (const req of requests) {
                const reqMag = Math.hypot(req.vec.x, req.vec.y);
                if (totalMag + reqMag <= maxAccel) {
                    allocated[req.key].x = req.vec.x;
                    allocated[req.key].y = req.vec.y;
                    totalAccX += req.vec.x;
                    totalAccY += req.vec.y;
                    totalMag += reqMag;
                } else {
                    const remaining = maxAccel - totalMag;
                    if (remaining > 0) {
                        const scale = remaining / reqMag;
                        allocated[req.key].x = req.vec.x * scale;
                        allocated[req.key].y = req.vec.y * scale;
                        totalAccX += allocated[req.key].x;
                        totalAccY += allocated[req.key].y;
                        totalMag = maxAccel;
                    } else {
                        allocated[req.key].x = 0;
                        allocated[req.key].y = 0;
                    }
                    break; // lower priorities get zero
                }
            }

            // Add noise (not part of any rule)
            const noiseAngle = random() * 2 * Math.PI;
            const noiseMag = noise * random();
            totalAccX += noiseMag * Math.cos(noiseAngle);
            totalAccY += noiseMag * Math.sin(noiseAngle);

            // Flight model: update velocity, clamp to topSpeed
            let newVx = bird.vx + totalAccX;
            let newVy = bird.vy + totalAccY;
            const spd = Math.hypot(newVx, newVy);
            if (spd > topSpeed) {
                newVx = (newVx / spd) * topSpeed;
                newVy = (newVy / spd) * topSpeed;
            }

            // Update position with wrapping
            let newX = bird.x + newVx;
            let newY = bird.y + newVy;
            newX = newX % size;
            if (newX < 0) newX += size;
            newY = newY % size;
            if (newY < 0) newY += size;

            newBirds.push({
                id: bird.id,
                x: newX,
                y: newY,
                vx: newVx,
                vy: newVy,
                avoid: [allocated.avoid.x, allocated.avoid.y],
                match: [allocated.match.x, allocated.match.y],
                centre: [allocated.centre.x, allocated.centre.y]
            });
        }

        // Compute alignment for this step
        let sumDirX = 0, sumDirY = 0;
        for (const b of newBirds) {
            const sp = Math.hypot(b.vx, b.vy);
            if (sp > 0) {
                sumDirX += b.vx / sp;
                sumDirY += b.vy / sp;
            }
        }
        const alignedLen = Math.hypot(sumDirX, sumDirY);
        const aligned = Math.round((alignedLen / newBirds.length) * 100);

        // Record move with birds in original order
        const orderedBirds = idOrder.map(id => newBirds.find(b => b.id === id));
        record("move", {birds: orderedBirds}, aligned);

        // Prepare for next step
        birds = newBirds.map(b => ({id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy}));
    }

    // Final alignment (same as last move)
    let sumDirX = 0, sumDirY = 0;
    for (const b of birds) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > 0) {
            sumDirX += b.vx / sp;
            sumDirY += b.vy / sp;
        }
    }
    const alignedLen = Math.hypot(sumDirX, sumDirY);
    const aligned = Math.round((alignedLen / birds.length) * 100);

    record("finish", {aligned}, aligned);
    return {aligned};
}
