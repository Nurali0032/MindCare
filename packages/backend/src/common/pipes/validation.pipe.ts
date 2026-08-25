import { BadRequestException, ValidationPipe, ValidationError } from '@nestjs/common';

/**
 * Creates the globally-configured validation pipe:
 * - `whitelist` strips properties not present in the DTO
 * - `forbidNonWhitelisted` rejects unknown properties with 400
 * - `transform` converts payloads into DTO class instances
 *
 * @returns A configured {@link ValidationPipe} instance.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    validationError: { target: false, value: false },
    exceptionFactory: (errors: ValidationError[]) =>
      new BadRequestException(formatValidationErrors(errors)),
  });
}

/**
 * Flattens class-validator constraint messages into a single
 * human-readable string for the error envelope.
 *
 * @param errors - Validation errors produced by class-validator.
 * @returns Joined message or a generic fallback.
 */
function formatValidationErrors(errors: ValidationError[]): string {
  const messages = errors
    .map((error) => (error.constraints ? Object.values(error.constraints) : []))
    .flat();

  return messages.length > 0 ? messages.join('; ') : 'Validation failed';
}
