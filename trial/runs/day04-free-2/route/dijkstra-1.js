function method(example, settings, record, random) {
  const { places, roads, from, to } = example;

  // Build adjacency list
  const graph = {};
  places.forEach(p => { graph[p.name] = []; });
  roads.forEach(([a, b, len]) => {
    graph[a].push({ neighbor: b, weight: len });
    graph[b].push({ neighbor: a, weight: len });
  });

  // Initialize Dijkstra's sets and maps
  const distance = {};
  const predecessor = {};
  const A = {}; // settled nodes
  const B = {}; // frontier nodes with tentative distances

  places.forEach(p => {
    distance[p.name] = Infinity;
    predecessor[p.name] = null;
  });
  distance[from] = 0;
  B[from] = 0;

  let settledCount = 0;

  while (Object.keys(B).length > 0) {
    // Select node in B with minimum distance
    let u = null;
    let minDist = Infinity;
    for (const node in B) {
      if (B[node] < minDist) {
        minDist = B[node];
        u = node;
      }
    }

    // Move u from B to A
    delete B[u];
    A[u] = true;
    settledCount++;

    // Record settlement
    record("check", { place: u, distance: distance[u] }, settledCount);

    // Stop when target is settled
    if (u === to) {
      break;
    }

    // Relax edges from u
    for (const edge of graph[u]) {
      const v = edge.neighbor;
      const w = edge.weight;
      if (A[v]) continue; // already settled

      const newDist = distance[u] + w;
      if (v in B) {
        if (newDist < distance[v]) {
          distance[v] = newDist;
          predecessor[v] = u;
          B[v] = newDist;
        }
      } else {
        // v is unseen (in C)
        distance[v] = newDist;
        predecessor[v] = u;
        B[v] = newDist;
      }
    }
  }

  // Reconstruct path from to back to from
  const route = [];
  let current = to;
  while (current !== null) {
    route.unshift(current);
    current = predecessor[current];
  }
  const length = distance[to];

  // Final record
  record("finish", { route, length }, settledCount);

  return { route, length };
}
