function method(example, settings, record, random) {
    const { places, roads, from, to } = example;
    // Build adjacency list
    const adj = {};
    for (const place of places) {
        adj[place.name] = [];
    }
    for (const [a, b, len] of roads) {
        adj[a].push({ neighbor: b, length: len });
        adj[b].push({ neighbor: a, length: len });
    }

    // Dijkstra's algorithm
    const dist = {};
    const prev = {};
    const settled = new Set();
    const pq = []; // priority queue: array of { node, dist }

    for (const place of places) {
        dist[place.name] = Infinity;
    }
    dist[from] = 0;

    function push(node, d) {
        pq.push({ node, dist: d });
    }
    function pop() {
        let minIdx = 0;
        for (let i = 1; i < pq.length; i++) {
            if (pq[i].dist < pq[minIdx].dist) minIdx = i;
        }
        return pq.splice(minIdx, 1)[0];
    }

    push(from, 0);
    let settledCount = 0;

    while (pq.length > 0) {
        const { node, dist: d } = pop();
        if (settled.has(node)) continue;
        if (d > dist[node]) continue; // stale entry
        settled.add(node);
        settledCount++;
        record("check", { place: node, distance: d }, settledCount);
        if (node === to) break;
        for (const { neighbor, length } of adj[node]) {
            if (settled.has(neighbor)) continue;
            const newDist = d + length;
            if (newDist < dist[neighbor]) {
                dist[neighbor] = newDist;
                prev[neighbor] = node;
                push(neighbor, newDist);
            }
        }
    }

    // Reconstruct path
    const route = [];
    let cur = to;
    while (cur !== undefined) {
        route.unshift(cur);
        if (cur === from) break;
        cur = prev[cur];
    }

    const totalLength = dist[to];
    record("finish", { route, length: totalLength }, settledCount);
    return { route, length: totalLength };
}
