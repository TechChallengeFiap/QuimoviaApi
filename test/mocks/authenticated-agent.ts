import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

export type AuthenticatedAgent = ReturnType<typeof request.agent>;

/**
 * Cliente HTTP de teste que manda `Authorization: Bearer <token>` em toda
 * chamada. Desde a #62 toda rota da aplicação completa (AppModule) exige login,
 * então as suítes que sobem o AppModule fazem as chamadas por aqui. Um
 * `.set('Authorization', ...)` na própria chamada continua valendo por cima.
 */
export function authenticatedAgent(
  app: INestApplication,
  token: string,
): AuthenticatedAgent {
  return request
    .agent(app.getHttpServer())
    .set('Authorization', `Bearer ${token}`);
}
