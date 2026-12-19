import { Inject, Injectable, Optional } from '@nestjs/common';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type { LotRepository } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { applyLotTransition } from './apply-lot-transition.js';
import type { LotActor } from './lot-actor.js';

/** QUARANTINED -> AVAILABLE: libera o lote após a suspeita ser afastada. */
@Injectable()
export class ReleaseLotFromQuarantineUseCase {
  constructor(
    @Inject(LOT_REPOSITORY) private readonly lots: LotRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly users?: UserRepository,
  ) {}

  async execute(
    chemicalProductId: string,
    lotId: string,
    actor?: LotActor | null,
  ): Promise<Lot> {
    return applyLotTransition({
      lots: this.lots,
      users: this.users,
      chemicalProductId,
      lotId,
      actor,
      description: 'Lote liberado da quarentena.',
      apply: (lot) => lot.releaseFromQuarantine(),
    });
  }
}
