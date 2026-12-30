function method(example, settings, record) {
  const at = new Map(example.places.map((place) => [place.name, place]));
  const roads = new Map(example.places.map((place) => [place.name, []]));
  for (const [a, b, length] of example.roads) {
    roads.get(a).push([b, length]);
    roads.get(b).push([a, length]);
  }
  const end = at.get(example.to);
  const straight = (name) => Math.hypot(at.get(name).x - end.x, at.get(name).y - end.y);
  const best = new Map([[example.from, 0]]);
  const before = new Map();
  const checked = new Set();
  while (true) {
    let next = null;
    let promise = Infinity;
    for (const [place, distance] of best) {
      const total = distance + straight(place);
      if (!checked.has(place) && (total < promise || (total === promise && place === example.to))) {
        next = place;
        promise = total;
      }
    }
    checked.add(next);
    record("check", { place: next, distance: best.get(next) }, checked.size);
    if (next === example.to) break;
    for (const [other, length] of roads.get(next)) {
      const distance = best.get(next) + length;
      if (!checked.has(other) && (!best.has(other) || distance < best.get(other))) {
        best.set(other, distance);
        before.set(other, next);
      }
    }
  }
  const route = [example.to];
  while (route[0] !== example.from) route.unshift(before.get(route[0]));
  const result = { route, length: best.get(example.to) };
  record("finish", result, checked.size);
  return result;
}
