import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';

/** Extracts the payload from the global response envelope. */
const data = (res: request.Response) => res.body.data;

/**
 * End-to-end flow: registration → OTP login → family link consent →
 * token refresh/logout. Requires running PostgreSQL and Redis
 * (CI service containers or `docker compose up -d`).
 *
 * Run: npm run test:e2e
 */
describe('Auth + link-consent (e2e)', () => {
  let app: INestApplication;

  // Unique per run so re-runs never collide with existing rows.
  // Format: +7 + 701 + 6 random digits + sequence digit = 10 digits.
  const rand6 = String(Math.floor(100000 + Math.random() * 900000));
  const patientPhone = `+7701${rand6}1`;
  const familyPhone = `+7701${rand6}2`;

  let patientToken: string;
  let familyToken: string;
  let refreshToken: string;
  let patientId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (phone: string, role: string) =>
    request(app.getHttpServer()).post('/auth/register').send({
      name: 'E2E Tester',
      phone,
      password: 'Sup3rSecret!',
      language: 'ru',
      role,
    });

  it('registers a patient and a family member', async () => {
    const patientRes = await register(patientPhone, 'PATIENT').expect(201);
    expect(data(patientRes).user.role).toBe('PATIENT');
    expect(data(patientRes).accessToken).toBeDefined();

    const familyRes = await register(familyPhone, 'FAMILY').expect(201);
    familyToken = data(familyRes).accessToken;
  });

  it('rejects duplicate phone registration', async () => {
    await register(patientPhone, 'PATIENT').expect(409);
  });

  it('link-patient creates a PENDING request with no data access yet', async () => {
    // Patient logs in via the dev OTP path (code fixed to "1234").
    await request(app.getHttpServer())
      .post('/auth/otp')
      .send({ phone: patientPhone })
      .expect(200);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone: patientPhone, otp: '1234' })
      .expect(200);
    patientToken = data(loginRes).accessToken;

    const me = await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', `Bearer ${patientToken}`)
      .expect(200);
    patientId = data(me).linkedPatientId;
    expect(patientId).toBeDefined();

    const linkRes = await request(app.getHttpServer())
      .post('/users/link-patient')
      .set('Authorization', `Bearer ${familyToken}`)
      .send({ patientPhone })
      .expect(201);
    expect(data(linkRes).status).toBe('PENDING');

    // Not approved yet → family must NOT see patient data.
    await request(app.getHttpServer())
      .get(`/activity/${patientId}`)
      .set('Authorization', `Bearer ${familyToken}`)
      .expect(403);
  });

  it('patient approves the request; family gains access', async () => {
    const requestsRes = await request(app.getHttpServer())
      .get('/users/link-requests')
      .set('Authorization', `Bearer ${patientToken}`)
      .expect(200);
    const requests = data(requestsRes);
    expect(requests).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/users/link-requests/${requests[0].id}/approve`)
      .set('Authorization', `Bearer ${patientToken}`)
      .expect(200)
      .expect((res) => {
        expect(data(res).status).toBe('APPROVED');
      });

    // Now approved → family sees the patient and their feed.
    const myPatients = await request(app.getHttpServer())
      .get('/users/my-patients')
      .set('Authorization', `Bearer ${familyToken}`)
      .expect(200);
    expect(
      (data(myPatients) as Array<{ id: string }>).some((p) => p.id === patientId),
    ).toBe(true);

    await request(app.getHttpServer())
      .get(`/activity/${patientId}`)
      .set('Authorization', `Bearer ${familyToken}`)
      .expect(200);
  });

  it('refreshes tokens and revokes them on logout', async () => {
    // Fresh OTP — codes are single-use and were consumed by the first login.
    await request(app.getHttpServer())
      .post('/auth/otp')
      .send({ phone: patientPhone })
      .expect(200);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone: patientPhone, otp: '1234' })
      .expect(200);
    refreshToken = data(loginRes).refreshToken;

    const refreshed = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(200);
    const newAccessToken = data(refreshed).accessToken;
    expect(newAccessToken).toBeDefined();

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${newAccessToken}`)
      .expect(204);

    // The rotated refresh token must now be revoked.
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });
});
