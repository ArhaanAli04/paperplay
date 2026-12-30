function method(example, settings, record, random) {
    const { places, roads, from, to } = example;
    
    // Build coordinate map
    const coords = {};
    for (const p of places) {
        coords[p.name] = { x: p.x, y: p.y };
    }
    
    // Build adjacency list
    const adj = {};
    for (const [a, b, len] of roads) {
        if (!adj[a]) adj[a] = [];
        if (!adj[b]) adj[b] = [];
        adj[a].push({ node: b, cost: len });
        adj[b].push({ node: a, cost: len });
    }
    
    // Heuristic: straight-line distance to goal
    const goalCoord = coords[to];
    function h(node) {
        const c = coords[node];
        return Math.hypot(c.x - goalCoord.x, c.y - goalCoord.y);
    }
    
    // A* data structures
    const gScore = {};
    const fScore = {};
    const parent = {};
    const openSet = []; // array of node names
    const openSetSet = new Set();
    const closedSet = new Set();
    
    const start = from;
    const goal = to;
    
    gScore[start] = 0;
    fScore[start] = h(start);
    parent[start] = null;
    openSet.push(start);
    openSetSet.add(start);
    
    let count = 0;
    let goalFound = false;
    
    while (openSet.length > 0) {
        // Find node in openSet with minimum fScore, tie-breaking in favor of goal
        let bestIdx = 0;
        let bestF = fScore[openSet[0]];
        for (let i = 1; i < openSet.length; i++) {
            const node = openSet[i];
            const f = fScore[node];
            if (f < bestF || (f === bestF && node === goal && openSet[bestIdx] !== goal)) {
                bestF = f;
                bestIdx = i;
            }
        }
        
        const current = openSet[bestIdx];
        openSet.splice(bestIdx, 1);
        openSetSet.delete(current);
        closedSet.add(current);
        
        count++;
        record("check", { place: current, distance: gScore[current] }, count);
        
        if (current === goal) {
            goalFound = true;
            break;
        }
        
        for (const { node: neighbor, cost } of adj[current] || []) {
            const tentativeG = gScore[current] + cost;
            if (!(neighbor in gScore) || tentativeG < gScore[neighbor]) {
                parent[neighbor] = current;
                gScore[neighbor] = tentativeG;
                fScore[neighbor] = tentativeG + h(neighbor);
                
                if (closedSet.has(neighbor)) {
                    closedSet.delete(neighbor);
                    if (!openSetSet.has(neighbor)) {
                        openSet.push(neighbor);
                        openSetSet.add(neighbor);
                    }
                } else if (!openSetSet.has(neighbor)) {
                    openSet.push(neighbor);
                    openSetSet.add(neighbor);
                }
            }
        }
    }
    
    // Reconstruct path
    const path = [];
    let node = goal;
    while (node !== null) {
        path.push(node);
        node = parent[node];
    }
    path.reverse();
    
    const length = gScore[goal];
    record("finish", { route: path, length }, count);
    
    return { route: path, length };
}
