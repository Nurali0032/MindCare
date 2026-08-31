import * as Joi from 'joi';

/**
 * Secrets that must never be used in a real deployment. The app fails fast
 * if any of these are supplied, preventing accidental use of the
 * placeholder/example values shipped in `.env.example`.
 */
const FORBIDDEN_JWT_SECRETS = new Set([
  '__REPLACE_WITH_64_HEX_CHARS_ACCESS_SECRET__',
  '__REPLACE_WITH_64_HEX_CHARS_REFRESH_SECRET__',
  'change-me-access-secret-min-32-chars!!',
  'change-me-refresh-secret-min-32-charss!',
]);

const isForbiddenSecret = (value: string): boolean =>
  FORBIDDEN_JWT_SECRETS.has(value);

/**
 * Joi schema validating every required environment variable at startup.
 * The application fails fast with a descriptive message when validation
 * does not pass.
 */
export const envValidationSchema = Joi.object({
  ANALYTICS_ADMIN_USER_IDS: Joi.string().allow('').default(''),
  // Application
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),

  // Database
  DATABASE_URL: Joi.string()
    .required()
    .pattern(/^postgres(ql)?:\/\//)
    .message('DATABASE_URL must be a valid PostgreSQL connection string'),

  // Redis
  REDIS_HOST: Joi.string().hostname().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // JWT
  JWT_ACCESS_SECRET: Joi.string()
    .min(32)
    .required()
    .invalid(...FORBIDDEN_JWT_SECRETS)
    .messages({
      'any.invalid':
        'JWT_ACCESS_SECRET is still set to a forbidden/placeholder value. ' +
        'Generate a real secret with: openssl rand -hex 32',
    }),
  JWT_REFRESH_SECRET: Joi.string()
    .min(32)
    .required()
    .invalid(...FORBIDDEN_JWT_SECRETS)
    .messages({
      'any.invalid':
        'JWT_REFRESH_SECRET is still set to a forbidden/placeholder value. ' +
        'Generate a real secret with: openssl rand -hex 32',
    }),
  JWT_ACCESS_EXPIRES: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES: Joi.string().default('30d'),
  BCRYPT_SALT_ROUNDS: Joi.number().integer().min(4).max(15).default(10),

  // Doctor self-registration (production safety gate — default: denied)
  ALLOW_DOCTOR_SIGNUP: Joi.boolean().default(false),

  // Rate limiting
  THROTTLE_TTL: Joi.number().integer().min(1000).default(60000),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),

  // Location retention (days of GPS history kept; older rows purged nightly)
  LOCATION_RETENTION_DAYS: Joi.number().integer().min(1).default(30),

  // CORS
  CORS_ORIGINS: Joi.string().default(
    'http://localhost:19006,http://localhost:8081,capacitor://localhost',
  ),

  // Twilio (optional in development — OTP is fixed to "1234")
  TWILIO_ACCOUNT_SID: Joi.string().allow('').default(''),
  TWILIO_AUTH_TOKEN: Joi.string().allow('').default(''),
  TWILIO_FROM_NUMBER: Joi.string().allow('').default(''),

  // Firebase Cloud Messaging (optional in development — pushes are logged)
  FIREBASE_SERVICE_ACCOUNT_BASE64: Joi.string().allow('').default(''),
});
