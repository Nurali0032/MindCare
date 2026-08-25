import { utilities, WinstonModuleOptions } from 'nest-winston';
import * as winston from 'winston';

/**
 * Builds the application-wide Winston logger configuration.
 *
 * - Development: colorised, human-readable console output (nest-like format).
 * - Production: JSON logs on the console plus rotating files
 *   (`logs/app.log` for everything, `logs/error.log` for errors only).
 *
 * @param nodeEnv - Current `NODE_ENV` value ('development' | 'production' | 'test').
 * @returns Options consumable by `WinstonModule.forRoot(...)`.
 */
export function buildWinstonLogger(nodeEnv: string): WinstonModuleOptions {
  const isProduction = nodeEnv === 'production';

  const consoleFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    utilities.format.nestLike('MindCare', {
      colors: !isProduction,
      prettyPrint: true,
      processId: isProduction,
      appName: true,
    }),
  );

  const jsonFormat = winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  );

  const transports: winston.transport[] = [
    new winston.transports.Console({
      level: isProduction ? 'info' : 'debug',
      format: isProduction ? jsonFormat : consoleFormat,
    }),
  ];

  if (isProduction) {
    transports.push(
      new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error',
        maxsize: 10 * 1024 * 1024,
        maxFiles: 5,
        format: jsonFormat,
      }),
      new winston.transports.File({
        filename: 'logs/app.log',
        maxsize: 20 * 1024 * 1024,
        maxFiles: 7,
        format: jsonFormat,
      }),
    );
  }

  return { transports };
}
