import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '@/app.module.js';
import { AUDIT_LOG_REPOSITORY } from '@/modules/audit-log/domain/repositories/audit-log.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { buildCorsOptions } from '@/shared/infrastructure/config/cors.config.js';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { AuditLogRepositoryMock } from '../mocks/audit-log-repository.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';

const FRONT_ORIGIN = 'http://localhost:3001';

describe('CORS (e2e)', () => {
  let app: INestApplication;

  async function createApp(corsOrigins?: string): Promise<INestApplication> {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn(async () => {}),
        $disconnect: jest.fn(async () => {}),
      })
      .overrideProvider(AUTH_CONFIG)
      .useValue(TEST_AUTH_CONFIG)
      .overrideProvider(AUDIT_LOG_REPOSITORY)
      .useClass(AuditLogRepositoryMock)
      .compile();

    const nestApp = moduleFixture.createNestApplication();
    // Mesma sequência do main.ts: só liga o CORS quando há origens configuradas.
    const corsOptions = buildCorsOptions({ CORS_ORIGINS: corsOrigins });
    if (corsOptions) {
      nestApp.enableCors(corsOptions);
    }
    await startTestApp(nestApp);
    return nestApp;
  }

  afterEach(async () => {
    await app.close();
  });

  describe('com CORS_ORIGINS configurada', () => {
    beforeEach(async () => {
      app = await createApp(FRONT_ORIGIN);
    });

    it('responde ao preflight de uma rota protegida com o header Authorization liberado', async () => {
      const response = await request(app.getHttpServer())
        .options('/auth/logout')
        .set('Origin', FRONT_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBe(
        FRONT_ORIGIN,
      );
      expect(response.headers['access-control-allow-headers']).toMatch(
        /authorization/i,
      );
      expect(response.headers['access-control-allow-methods']).toContain(
        'POST',
      );
      expect(
        response.headers['access-control-allow-credentials'],
      ).toBeUndefined();
    });

    it('mantém o header de CORS na resposta 401, para o front conseguir lê-la', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Origin', FRONT_ORIGIN)
        .expect(401);

      expect(response.headers['access-control-allow-origin']).toBe(
        FRONT_ORIGIN,
      );
    });

    it('não libera uma origem fora da lista', async () => {
      const response = await request(app.getHttpServer())
        .options('/auth/logout')
        .set('Origin', 'http://site-malicioso.example')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization');

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('sem CORS_ORIGINS', () => {
    beforeEach(async () => {
      app = await createApp(undefined);
    });

    it('não envia headers de CORS a nenhuma origem', async () => {
      const response = await request(app.getHttpServer())
        .get('/')
        .set('Origin', FRONT_ORIGIN)
        .expect(200);

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
