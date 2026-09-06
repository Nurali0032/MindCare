import { OfflineDetectionCron } from './offline-detection.cron';

describe('OfflineDetectionCron', () => {
  it('evaluates an overnight check window in Almaty time', () => {
    const configService = {
      get: jest.fn().mockReturnValue('22-6'),
    };
    const cron = new OfflineDetectionCron(
      {} as never,
      configService as never,
      {} as never,
      {} as never,
    );
    const subject = cron as unknown as {
      isCheckHourAllowed(now: Date): boolean;
    };

    // 18:00 UTC is 23:00 in Almaty (UTC+5), inside 22:00–06:00.
    expect(subject.isCheckHourAllowed(new Date('2026-09-01T18:00:00.000Z'))).toBe(true);
    // 08:00 UTC is 13:00 in Almaty, outside the overnight window.
    expect(subject.isCheckHourAllowed(new Date('2026-09-01T08:00:00.000Z'))).toBe(
      false,
    );
  });
});
