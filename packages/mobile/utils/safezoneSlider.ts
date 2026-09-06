/** Converts an absolute touch coordinate into a stepped SafeZone radius. */
export function radiusFromTrackPageX(
  touchPageX: number,
  trackPageX: number,
  trackWidth: number,
  minRadius: number,
  maxRadius: number,
  step: number,
): number {
  const safeWidth = Math.max(trackWidth, 1);
  const localX = touchPageX - trackPageX;
  const ratio = Math.min(1, Math.max(0, localX / safeWidth));
  return (
    Math.round((minRadius + ratio * (maxRadius - minRadius)) / step) * step
  );
}
