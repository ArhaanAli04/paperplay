function method(example, settings, record, random) {
    const L = example.size;
    const birds = example.birds.map(b => ({ ...b }));
    const N = birds.length;
    const r = settings.near;
    const v = settings.speed;
    const noise = settings.noise;
    const moves = settings.moves;
    const r2 = r * r;

    function dist2(x1, y1, x2, y2) {
        let dx = x1 - x2;
        let dy = y1 - y2;
        if (dx > L / 2) dx -= L;
        else if (dx < -L / 2) dx += L;
        if (dy > L / 2) dy -= L;
        else if (dy < -L / 2) dy += L;
        return dx * dx + dy * dy;
    }

    function computeAligned(birdsArray) {
        let sumX = 0, sumY = 0;
        for (const b of birdsArray) {
            sumX += Math.cos(b.angle);
            sumY += Math.sin(b.angle);
        }
        const mag = Math.sqrt(sumX * sumX + sumY * sumY);
        return Math.round((mag / N) * 100);
    }

    for (let step = 0; step < moves; step++) {
        const newBirds = birds.map(bird => {
            let sumSin = 0, sumCos = 0, count = 0;
            for (const other of birds) {
                if (dist2(bird.x, bird.y, other.x, other.y) <= r2) {
                    sumSin += Math.sin(other.angle);
                    sumCos += Math.cos(other.angle);
                    count++;
                }
            }
            const avgAngle = Math.atan2(sumSin / count, sumCos / count);
            const delta = (random() - 0.5) * noise;
            const newAngle = avgAngle + delta;
            let newX = bird.x + v * Math.cos(bird.angle);
            let newY = bird.y + v * Math.sin(bird.angle);
            newX = ((newX % L) + L) % L;
            newY = ((newY % L) + L) % L;
            return { id: bird.id, x: newX, y: newY, angle: newAngle };
        });

        birds.forEach((b, i) => {
            b.x = newBirds[i].x;
            b.y = newBirds[i].y;
            b.angle = newBirds[i].angle;
        });

        const aligned = computeAligned(birds);
        record("move", { birds: birds.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle })) }, aligned);
    }

    const finalAligned = computeAligned(birds);
    record("finish", { aligned: finalAligned }, finalAligned);
    return { aligned: finalAligned };
}
