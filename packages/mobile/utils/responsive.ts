import { Dimensions } from 'react-native';

/**
 * Screen-size normalization helpers.
 *
 * Layout numbers in `constants/` were designed against a 375pt-wide
 * base device (iPhone 13 mini class). On smaller phones elements must
 * shrink a little; on tablets they must grow — but both are clamped so
 * touch targets stay usable and tablets don't get comically large UI.
 *
 * All helpers round to whole points to avoid sub-pixel seams.
 */
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

/** Never scale below this factor (small phones stay usable). */
const MIN_SCALE_FACTOR = 0.85;

/** Never scale above this factor (tablets stay restrained). */
const MAX_SCALE_FACTOR = 1.3;

const { width, height } = Dimensions.get('window');

/** Uniform clamped scale factor for this device. */
const SCALE_FACTOR = Math.min(
  Math.max(
    Math.min(width / BASE_WIDTH, height / BASE_HEIGHT),
    MIN_SCALE_FACTOR,
  ),
  MAX_SCALE_FACTOR,
);

/**
 * Linear horizontal scale (dimensions, icons, radii).
 *
 * @param size - Size designed for the 375pt base width.
 */
export function scale(size: number): number {
  return Math.round(size * SCALE_FACTOR);
}

/**
 * Vertical scale — reacts to tall/short screens (map heights, heroes).
 *
 * @param size - Size designed for the 812pt base height.
 */
export function verticalScale(size: number): number {
  const raw = size * (height / BASE_HEIGHT);
  return Math.round(
    Math.min(Math.max(raw, size * MIN_SCALE_FACTOR), size * MAX_SCALE_FACTOR),
  );
}

/**
 * Moderate scale — gentler curve meant for typography, so headings
 * grow less aggressively than layout boxes.
 *
 * @param size - Size designed for the 375pt base width.
 * @param factor - How much of the linear scale to apply (0–1).
 */
export function moderateScale(size: number, factor = 0.5): number {
  return Math.round(size + (scale(size) - size) * factor);
}
