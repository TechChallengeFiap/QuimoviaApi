import { Inject, Injectable, Optional } from '@nestjs/common';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type { LotRepository } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { applyLotTransition } from './apply-lot-transition.js';
import type { LotActor } from './lot-actor.js';

export interface ReleaseLotInput {
  /** Operação que está retirando o lote. Obrigatória quando o lote está reservado. */
  operationId?: string;
}

/**
 * Saída definitiva do lote inteiro do porto (-> RELEASED).
 *
 * A entidade aplica a regra de movimentação: lotes AVAILABLE saem por qualquer
 * operação; lotes RESERVED só pela operação que os reservou. Com quantidade
 * reservada para cargas, a saída acontece pela movimentação das cargas.
 */
@Injectable()
export class ReleaseLotUseCase {
  constructor(
    @Inject(LOT_REPOSITORY) private readonly lots: LotRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly users?: UserRepository,
  ) {}

  async execute(
    chemicalProductId: string,
    lotId: string,
    input: ReleaseLotInput = {},
    actor?: LotActor | null,
  ): Promise<Lot> {
    return applyLotTransition({
      lots: this.lots,
      users: this.users,
      chemicalProductId,
      lotId,
      actor,
      description: 'Saída definitiva do lote registrada manualmente.',
      apply: (lot) => lot.release(input.operationId),
    });
  }
}
