// Simple moving average. Entries before a full window exist are null, so the line starts once `period` values are available.
export function sma(values: number[], period: number): (number | null)[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v;
    if (i >= period) sum -= values[i - period]!;
    return i >= period - 1 ? sum / period : null;
  });
}
