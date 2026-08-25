import type { Language, TaskCategory } from '../types';

export const COLORS = {
  primary: '#2D6A4F',
  accent: '#52B788',
  cta: '#F4A261',
  background: '#F8F5F0',
  text: '#264653',
  danger: '#E63946',
  white: '#FFFFFF',
  successBackground: '#E1F5EE',
  textSecondary: '#52796F',
  info: '#457B9D',
} as const;

export const FONTS = {
  SM: 13,
  MD: 16,
  BUTTON: 18,
  LG: 20,
  XL: 26,
  XXL: 32,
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

export const SIZES = {
  AVATAR: 40,
  CHECKBOX: 28,
  CHECKMARK_ICON: 18,
  ACTIVITY_DOT: 12,
  TOUCH_TARGET_MIN: 60,
  SOS_HEIGHT: 60,
  CONTACT_BUTTON_MIN_HEIGHT: 90,
  CONTACT_BUTTON_MIN_WIDTH: 80,
  TAB_BAR_HEIGHT: 64,
  TAB_BAR_HEIGHT_LARGE: 96,
  TAB_ICON: 24,
  TAB_ICON_LARGE: 30,
  INPUT_HEIGHT: 60,
  TOAST_TOP_OFFSET: 60,
  FAB_SIZE: 56,
} as const;

export const API_URL = 'http://192.168.0.23:3000';

export const PLAN_PRICE = 2990;

export const LANGUAGES = ['kk', 'ru', 'en'] as const;

export const DEFAULT_LANGUAGE: Language = 'kk';

export const REQUEST_TIMEOUT_MS = 10000;

export const DEFAULT_QUERY_STALE_TIME_MS = 30000;

export const QUERY_RETRY_COUNT = 2;

export const LOCATION_UPDATE_INTERVAL_MS = 30000;

export const LOCATION_DISTANCE_METERS = 0;

export const LOCATION_HISTORY_HOURS = 24;

export const LOCATION_HISTORY_STALE_TIME_MS = 30000;

export const ACTIVITY_REFETCH_INTERVAL_MS = 60000;

export const ACTIVITY_PAGE_SIZE = 20;

export const OTP_LENGTH = 4;

export const PHONE_NATIONAL_LENGTH = 10;

export const MIN_NAME_LENGTH = 3;

export const MAX_VISIBLE_TODAY_TASKS = 5;

export const GREETING_MORNING_START_HOUR = 6;

export const GREETING_AFTERNOON_START_HOUR = 12;

export const GREETING_EVENING_START_HOUR = 18;

export const DOCTOR_RELATION = 'doctor';

export const TOAST_VISIBLE_MS = 2500;

export const TOAST_ANIM_MS = 180;

export const MAP_HEIGHT = 240;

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
