function method({ requests, slots }, settings, record) {
  const places = slots.map(() => undefined);
  let missing = 0;
  requests.forEach((page, now) => {
    const held = () => places.flatMap((one, i) => (one ? [{ page: one.page, slot: i + 1 }] : []));
    const there = places.find((one) => one?.page === page);
    if (there) {
      there.used = now;
      record("hit", { page, held: held() }, missing);
      return;
    }
    missing++;
    const free = places.indexOf(undefined);
    if (free >= 0) {
      places[free] = { page, since: now, used: now };
      record("load", { page, slot: free + 1, held: held() }, missing);
      return;
    }
    // The one that wasn't used for the longest time goes
    const goes = places.reduce((a, b) => (b.used < a.used ? b : a));
    const slot = places.indexOf(goes);
    places[slot] = { page, since: now, used: now };
    record("swap", { page, slot: slot + 1, old: goes.page, held: held() }, missing);
  });
  return { missing };
}
