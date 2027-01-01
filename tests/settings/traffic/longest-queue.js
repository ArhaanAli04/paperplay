// The longest queue goes first: the light changes as soon as more cars wait on the other side. Written by hand
function method(example, settings, record) {
  const { seconds, north, east } = example;
  const rule = (waiting, side) => waiting[1 - side].length > waiting[side].length;
  return drive({ seconds, arrivals: [north, east], shortest: settings.shortestGreen, rule, record });
}

function drive({ seconds, arrivals, shortest, rule, record }) {
  const waiting = [[], []];
  const next = [0, 0];
  const names = ["north", "east"];
  let [side, green, lost, waited, came] = [0, 0, 0, 0, 0];
  const average = () => Math.round((10 * waited) / Math.max(1, came)) / 10;
  for (let second = 0; second < seconds; second++) {
    for (const from of [0, 1]) {
      while (arrivals[from][next[from]] === second) {
        waiting[from].push(second);
        next[from]++;
        came++;
      }
    }
    if (lost > 0) lost--;
    else {
      if (second % 2 === 0) waiting[side].shift();
      green++;
      if (green >= shortest && rule(waiting, side, green)) {
        side = 1 - side;
        green = 0;
        lost = 4;
        record("change", { second, green: names[side], north: waiting[0].length, east: waiting[1].length }, average());
      }
    }
    waited += waiting[0].length + waiting[1].length;
  }
  const result = { waited: average() };
  record("finish", result, result.waited);
  return result;
}
