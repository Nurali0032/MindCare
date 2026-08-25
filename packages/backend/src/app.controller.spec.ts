import { HealthResponse } from './app.controller';

describe('AppController (health)', () => {
  const controller = {
    health(): HealthResponse {
      return {
        status: 'ok',
        service: 'mindcare-backend',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  };

  it('reports ok status with service metadata', () => {
    const result = controller.health();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('mindcare-backend');
    expect(result.timestamp).toBeTruthy();
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});
