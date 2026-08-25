import type { TFunction } from 'i18next';
import { PHONE_NATIONAL_LENGTH } from '../constants';

const MS_PER_MINUTE = 60000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const PHONE_COUNTRY_CODE = '7';
const PHONE_GROUP_LENGTHS = [3, 3, 2, 2] as const;

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}`;
}

export function formatRelativeTime(iso: string, t: TFunction): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const diffMinutes = Math.max(
    0,
    Math.round((Date.now() - date.getTime()) / MS_PER_MINUTE),
  );
  if (diffMinutes < 1) {
    return t('time.just_now');
  }
  if (diffMinutes < MINUTES_PER_HOUR) {
    return t('time.minutes_ago', { minutes: diffMinutes });
  }
  const hours = Math.floor(diffMinutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) {
    return t('time.hours_ago', { hours });
  }
  return `${formatDateShort(iso)} ${formatTime(iso)}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatNationalPhone(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, '').slice(0, PHONE_NATIONAL_LENGTH);
  let output = '';
  let cursor = 0;
  for (const groupLength of PHONE_GROUP_LENGTHS) {
    if (cursor >= digits.length) {
      break;
    }
    const group = digits.slice(cursor, cursor + groupLength);
    output += (output.length > 0 ? ' ' : '') + group;
    cursor += groupLength;
  }
  return output;
}

export function normalizePhone(rawDigits: string): string | null {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length !== PHONE_NATIONAL_LENGTH) {
    return null;
  }
  return `+${PHONE_COUNTRY_CODE}${digits}`;
}
