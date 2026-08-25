import { createHash } from 'crypto';

/**
 * Computes a hex-encoded SHA-256 hash of the given value.
 * Used for storing OTP codes and refresh tokens as irreversible hashes.
 *
 * @param value - Raw value to hash.
 * @returns Hex-encoded SHA-256 digest.
 */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
