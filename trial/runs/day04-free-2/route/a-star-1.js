function method(example, settings, record, random) {
    const placesMap = {};
    for (const p of example.places) {
        placesMap[p.name] = p;
    }

    const adj = {};
    for (const [u, v, len] of example.roads) {
        if (!adj[u]) adj[u] = [];
        if (!adj[v]) adj[v] = [];
        adj[u].push({ node: v, cost: len });
        adj[v].push({ node: u, cost: len });
    }

    const start = example.from;
    const goal = example.to;

    const heuristic = (name) => {
        const a = placesMap[name];
        const b = placesMap[goal];
        return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const gScore = {};
    const fScore = {};
    const predecessor = {};
    const openSet = [];
    const closedSet = new Set();

    gScore[start] = 0;
    fScore[start] = heuristic(start);
    openSet.push(start);

    let settledCount = 0;
    let goalFound = false;

    while (openSet.length > 0) {
        // select node with smallest f, tie-break: prefer goal, then lexicographically smallest name
        let bestIdx = 0;
        let bestNode = openSet[0];
        let bestF = fScore[bestNode];
        for (let i = 1; i < openSet.length; i++) {
            const node = openSet[i];
            const f = fScore[node];
            if (f < bestF) {
                bestF = f;
                bestIdx = i;
                bestNode = node;
            } else if (f === bestF) {
                if (node === goal && bestNode !== goal) {
                    bestIdx = i;
                    bestNode = node;
                } else if (node !== goal && bestNode !== goal && node < bestNode) {
                    bestIdx = i;
                    bestNode = node;
                }
            }
        }

        const current = bestNode;
        openSet.splice(bestIdx, 1);
        closedSet.add(current);
        settledCount++;

        record("check", { place: current, distance: gScore[current] }, settledCount);

        if (current === goal) {
            goalFound = true;
            break;
        }

        const neighbors = adj[current] || [];
        for (const { node: neighbor, cost } of neighbors) {
            const tentativeG = gScore[current] + cost;
            if (!(neighbor in gScore) || tentativeG < gScore[neighbor]) {
                gScore[neighbor] = tentativeG;
                fScore[neighbor] = tentativeG + heuristic(neighbor);
                predecessor[neighbor] = current;

                if (closedSet.has(neighbor)) {
                    closedSet.delete(neighbor);
                    openSet.push(neighbor);
                } else if (!openSet.includes(neighbor)) {
                    openSet.push(neighbor);
                }
            }
        }
    }

    let route = [];
    let length = 0;
    if (goalFound) {
        let node = goal;
        while (node !== undefined && node !== null) {
            route.push(node);
            node = predecessor[node];
        }
        route.reverse();
        length = gScore[goal];
    }

    record("finish", { route, length }, settledCount);
    return { route, length };
}
