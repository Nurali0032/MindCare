import type { Language, TaskCategory } from '../types';
import { moderateScale, scale, verticalScale } from '../utils/responsive';

/**
 * Brand palette — primary is Deep Crystal Blue (#1317EA).
 * `accent` is the reserved success/done/online green; do not reuse it
 * for decorative highlights, use `primary` / `primarySoft` instead.
 */
export const COLORS = {
  primary: '#1317EA',
  primaryDark: '#0D10B8',
  primarySoft: '#EAEBFE',
  accent: '#52B788',
  cta: '#F4A261',
  background: '#F6F7FB',
  border: '#E1E3EE',
  text: '#1A1E3C',
  danger: '#E63946',
  white: '#FFFFFF',
  successBackground: '#E1F5EE',
  textSecondary: '#5A5F7A',
  info: '#457B9D',
} as const;

/** Typography scale — gently normalized across device sizes. */
export const FONTS = {
  SM: moderateScale(13),
  MD: moderateScale(16),
  BUTTON: moderateScale(18),
  LG: moderateScale(20),
  XL: moderateScale(26),
  XXL: moderateScale(32),
} as const;

export const SPACING = {
  XS: 4,
  SM: 8,
  MD: 12,
  LG: 16,
  XL: 24,
  XXL: 32,
} as const;

export const RADIUS = {
  SM: 8,
  MD: 12,
  LG: 16,
  XL: 24,
  FULL: 999,
} as const;

/**
 * Component sizes — scaled per device with hard floors so touch
 * targets never drop below the ~44pt accessibility minimum and never
 * balloon on tablets. `CONTENT_MAX_WIDTH` centers content on tablets
 * instead of stretching edge-to-edge.
 */
export const SIZES = {
  AVATAR: scale(40),
  CHECKBOX: scale(28),
  CHECKMARK_ICON: scale(18),
  ACTIVITY_DOT: scale(12),
  TOUCH_TARGET_MIN: Math.max(scale(60), 52),
  SOS_HEIGHT: Math.max(scale(60), 52),
  CONTACT_BUTTON_MIN_HEIGHT: Math.max(scale(90), 76),
  CONTACT_BUTTON_MIN_WIDTH: Math.max(scale(80), 68),
  TAB_BAR_HEIGHT: Math.max(scale(64), 56),
  TAB_BAR_HEIGHT_LARGE: Math.max(scale(96), 84),
  TAB_ICON: scale(24),
  TAB_ICON_LARGE: scale(30),
  INPUT_HEIGHT: Math.max(scale(60), 52),
  TOAST_TOP_OFFSET: scale(60),
  FAB_SIZE: Math.max(scale(56), 48),
} as const;

/** Maximum width for main content columns (tablets get centered UI). */
export const CONTENT_MAX_WIDTH = 520;

/**
 * Backend base URL. Overridable per environment via `.env`
 * (`EXPO_PUBLIC_API_URL`) — never hardcode a LAN IP here.
 *
 * In production we enforce HTTPS: if a plaintext `http://` URL is supplied
 * we upgrade it to `https://` so tokens, phone numbers and patient GPS
 * never transit in cleartext. Expo's socket.io client upgrades
 * `https://` to `wss://` automatically. Dev/LAN builds may keep `http://`.
 */
const RAW_API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

function resolveApiUrl(raw: string): string {
  const isProduction = process.env.NODE_ENV === 'production';
  const normalized = raw.replace(/\/+$/, '');
  if (!isProduction) {
    return normalized;
  }
  try {
    const url = new URL(normalized);
    if (url.protocol === 'http:') {
      console.warn(
        '[config] EXPO_PUBLIC_API_URL uses http:// in production; forcing https://',
      );
      url.protocol = 'https:';
      return url.toString();
    }
  } catch {
    // fall through and return the raw value if it is not a valid URL
  }
  return normalized;
}

export const API_URL = resolveApiUrl(RAW_API_URL);

export const PLAN_PRICE = 2990;

export const LANGUAGES = ['kk', 'ru', 'en'] as const;

export const DEFAULT_LANGUAGE: Language = 'kk';

export const REQUEST_TIMEOUT_MS = 10000;

export const DEFAULT_QUERY_STALE_TIME_MS = 30000;

export const QUERY_RETRY_COUNT = 2;

export const LOCATION_UPDATE_INTERVAL_MS = 30000;

export const LOCATION_DISTANCE_METERS = 10;

export const LOCATION_HISTORY_HOURS = 24;

export const LOCATION_HISTORY_STALE_TIME_MS = 30000;

export const ACTIVITY_REFETCH_INTERVAL_MS = 60000;

export const ACTIVITY_PAGE_SIZE = 20;

export const OTP_LENGTH = 6;

export const PHONE_NATIONAL_LENGTH = 10;

export const MIN_NAME_LENGTH = 3;

export const MAX_VISIBLE_TODAY_TASKS = 5;

export const GREETING_MORNING_START_HOUR = 6;

export const GREETING_AFTERNOON_START_HOUR = 12;

export const GREETING_EVENING_START_HOUR = 18;

export const DOCTOR_RELATION = 'doctor';

export const TOAST_VISIBLE_MS = 2500;

export const TOAST_ANIM_MS = 180;

export const MAP_HEIGHT = verticalScale(240);

export const MAP_EDGE_PADDING = 50;

export const REGION_LATITUDE_DELTA = 0.02;

export const REGION_LONGITUDE_DELTA = 0.02;

export const ONLINE_WINDOW_MS = 600000;

export const PULSE_DURATION_MS = 1600;

export const MARKER_DOT_SIZE = 16;

export const MARKER_RING_SIZE = 48;

export const SWIPE_ACTION_WIDTH = 88;

export const SWIPE_TRIGGER_DISTANCE = 56;

export const SWIPE_STAY_OPEN_MIN_DISTANCE = 44;

export const SWIPE_HORIZONTAL_ACTIVATION_DISTANCE = 10;

export const TASK_TITLE_MAX_LENGTH = 100;

export const TASK_CATEGORY_EMOJI: Record<TaskCategory, string> = {
  PILL: '💊',
  WALK: '🚶',
  MEAL: '🍽',
  OTHER: '✅',
};

export const NOTIFICATION_CHANNEL_TASKS = 'tasks';

export const REMINDER_LEAD_MINUTES = 10;

export const REMINDER_MAX_SCHEDULED = 10;
