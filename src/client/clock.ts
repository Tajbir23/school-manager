/** Server-adjusted clock so last-write-wins works across devices with wrong time. */
let offset = 0;

export const clock = {
  now: () => Date.now() + offset,
  setOffset(ms: number) {
    if (Number.isFinite(ms) && Math.abs(ms) < 10 * 365 * 24 * 3600 * 1000) offset = Math.round(ms);
  },
  getOffset: () => offset,
};
