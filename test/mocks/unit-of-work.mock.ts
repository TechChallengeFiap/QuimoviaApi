import type { UnitOfWork } from '@/shared/application/contracts/unit-of-work.contract.js';

/**
 * Unidade de trabalho de teste: executa o trabalho direto, sem transação.
 * Com os repositórios em memória não há o que desfazer; `runs` permite
 * verificar que o caso de uso agrupou as escritas.
 */
export class UnitOfWorkMock implements UnitOfWork {
  runs = 0;

  async run<T>(work: () => Promise<T>): Promise<T> {
    this.runs += 1;
    return work();
  }
}
