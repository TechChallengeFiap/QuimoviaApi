import { INestApplication } from '@nestjs/common';

/**
 * Inicializa a aplicação e deixa o servidor HTTP escutando numa porta livre.
 *
 * O supertest só reaproveita um servidor que já está escutando: sem isso, cada
 * `request(app.getHttpServer())` abre e fecha uma porta efêmera só para si. São
 * milhares de aberturas por rodada da suíte e, de vez em quando, duas delas
 * caem na mesma porta — a requisição chega ao servidor de outra suíte e o teste
 * falha com `socket hang up` ou com um 404 inesperado, sem relação nenhuma com
 * a regra que ele verifica.
 *
 * O `afterEach` de cada suíte continua responsável por fechar a aplicação.
 */
export async function startTestApp(app: INestApplication): Promise<INestApplication> {
  await app.init();
  await app.listen(0);

  return app;
}
