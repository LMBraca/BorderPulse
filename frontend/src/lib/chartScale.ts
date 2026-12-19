/**
 * Round-number axis for wait-time charts: ticks like 130/140/150 minutes instead of the data's own
 * values (137/144/151). Returns the axis bounds and the tick values, about `target` intervals.
 */
export function niceScale(min: number, max: number, target = 4): { lo: number; hi: number; ticks: number[] } {
  // Never finer than 1 min for short waits, 5 min up to an hour, 10 min beyond
  const minStep = max <= 10 ? 1 : max <= 60 ? 5 : 10;
  const raw = Math.max(max - min, 1) / target;
  const step = [1, 2, 5, 10, 15, 20, 30, 60, 120, 240].find((s) => s >= raw && s >= minStep) ?? Math.ceil(raw / 60) * 60;
  let lo = Math.max(0, Math.floor(min / step) * step);
  let hi = Math.ceil(max / step) * step;
  // A nearly flat line gets a step of room on each side instead of hugging an edge
  if (max - min < step) {
    lo = Math.max(0, lo - (lo === min ? step : 0));
    hi = hi + (hi === max ? step : 0);
  }
  if (hi === lo) hi = lo + step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return { lo, hi, ticks };
}
