const BUFFER_MIN = 0;
const BUFFER_MAX = 2000;
export const DEFAULT_BUFFER_DISTANCE = 0;

export const clampBuffer = (value: number): number => {
  if (!Number.isFinite(value)) return DEFAULT_BUFFER_DISTANCE;
  return Math.min(BUFFER_MAX, Math.max(BUFFER_MIN, value));
};
