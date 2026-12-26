/** A fair whole number from 0 to max - 1. Rejects the uneven tail, so no result is favoured. */
export function pick(max: number): number {
  const limit = Math.floor(2 ** 32 / max) * max;
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % max;
}
