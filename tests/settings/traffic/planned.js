// A fixed plan: both greens get a share of the time that fits how many cars come from their side. Written by hand
function method(example, settings, record) {
  const { seconds, north, east } = example;
  const arrivals = [north, east];
  // On green, one car leaves every 2 seconds. After a change, nobody leaves for 4 seconds
  const load = arrivals.map((cars) => cars.length / seconds / 0.5);
  const sum = load[0] + load[1];
  // Webster's formula for the whole round, with 8 lost seconds in it
  const round = Math.min(120, (1.5 * 8 + 5) / (1 - Math.min(0.95, sum)));
  const greens = load.map((one) => ((round - 8) * one) / sum);
  const rule = (waiting, side, green) => green >= greens[side];
  return drive({ seconds, arrivals, shortest: settings.shortestGreen, rule, record });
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
