function method(example, settings, record, random) {
    const { size, birds } = example;
    const { near, speed, noise, moves } = settings;
    const N = birds.length;
    const L = size;
    
    // Helper for periodic distance
    function dist(x1, y1, x2, y2) {
        let dx = Math.abs(x1 - x2);
        let dy = Math.abs(y1 - y2);
        dx = Math.min(dx, L - dx);
        dy = Math.min(dy, L - dy);
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    // Current state
    let currentBirds = birds.map(b => ({ ...b }));
    
    for (let step = 0; step < moves; step++) {
        // Compute new angles and positions for all birds simultaneously
        const newBirds = [];
        for (let i = 0; i < N; i++) {
            const bird = currentBirds[i];
            let sumSin = 0;
            let sumCos = 0;
            let count = 0;
            
            // Find neighbors including self
            for (let j = 0; j < N; j++) {
                const other = currentBirds[j];
                if (dist(bird.x, bird.y, other.x, other.y) <= near) {
                    sumSin += Math.sin(other.angle);
                    sumCos += Math.cos(other.angle);
                    count++;
                }
            }
            
            // Average direction
            const avgSin = sumSin / count;
            const avgCos = sumCos / count;
            const meanAngle = Math.atan2(avgSin, avgCos);
            
            // Random perturbation
            const delta = (random() - 0.5) * noise;
            const newAngle = meanAngle + delta;
            
            // New position
            let newX = bird.x + speed * Math.cos(newAngle);
            let newY = bird.y + speed * Math.sin(newAngle);
            
            // Periodic wrap
            newX = ((newX % L) + L) % L;
            newY = ((newY % L) + L) % L;
            
            newBirds.push({ id: bird.id, x: newX, y: newY, angle: newAngle });
        }
        
        currentBirds = newBirds;
        
        // Compute order parameter
        let sumCosAll = 0;
        let sumSinAll = 0;
        for (const b of currentBirds) {
            sumCosAll += Math.cos(b.angle);
            sumSinAll += Math.sin(b.angle);
        }
        const magnitude = Math.sqrt(sumCosAll * sumCosAll + sumSinAll * sumSinAll);
        const aligned = Math.round(magnitude / N * 100);
        
        record("move", { birds: currentBirds.map(b => ({ ...b })) }, aligned);
    }
    
    // Final aligned value (same as last move)
    let sumCosAll = 0;
    let sumSinAll = 0;
    for (const b of currentBirds) {
        sumCosAll += Math.cos(b.angle);
        sumSinAll += Math.sin(b.angle);
    }
    const magnitude = Math.sqrt(sumCosAll * sumCosAll + sumSinAll * sumSinAll);
    const aligned = Math.round(magnitude / N * 100);
    
    record("finish", { aligned }, aligned);
    return { aligned };
}
