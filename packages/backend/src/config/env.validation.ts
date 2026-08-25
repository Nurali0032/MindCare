import * as Joi from 'joi';

/**
 * Joi schema validating every required environment variable at startup.
 * The application fails fast with a descriptive message when validation
 * does not pass.
 */
export const envValidationSchema = Joi.object({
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
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES: Joi.string().default('30d'),
  BCRYPT_SALT_ROUNDS: Joi.number().integer().min(4).max(15).default(10),

  // Doctor self-registration (production safety gate — default: denied)
  ALLOW_DOCTOR_SIGNUP: Joi.boolean().default(false),

  // Rate limiting
  THROTTLE_TTL: Joi.number().integer().min(1000).default(60000),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),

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
