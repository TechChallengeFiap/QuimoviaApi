import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Injectable } from '@nestjs/common';
import type { UnitOfWork } from '@/shared/application/contracts/unit-of-work.contract.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

const transactionStorage = new AsyncLocalStorage<Prisma.TransactionClient>();

/**
 * Transação aberta pela unidade de trabalho na chamada atual, se houver.
 * Os repositórios que participam de operações com mais de um agregado gravam
 * por ela, para entrarem na mesma transação do banco.
 */
export function currentPrismaTransaction():
  Prisma.TransactionClient | undefined {
  return transactionStorage.getStore();
}

/** Unidade de trabalho sobre uma transação interativa do Prisma. */
@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    // Já dentro de uma unidade de trabalho: participa da mesma transação.
    if (transactionStorage.getStore()) {
      return work();
    }

    return this.prisma.$transaction((transaction) =>
      transactionStorage.run(transaction, work),
    );
  }
}
