import { Inject, Injectable, Optional } from '@nestjs/common';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { recordLotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { CHEMICAL_PRODUCT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/chemical-product.repository.js';
import type { ChemicalProductRepository } from '@/modules/chemical-products/domain/repositories/chemical-product.repository.js';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type { LotRepository } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { resolveLotActor, type LotActor } from './lot-actor.js';

export interface CreateLotInput {
  lotNumber: string;
  quantity: number;
  /** Unidade de medida da quantidade. Sem ela, o lote é registrado em kg. */
  unit?: string;
}

/**
 * Registra o recebimento de um lote de um produto químico.
 *
 * Apenas produtos ativos podem ser utilizados em novas operações, portanto só
 * eles recebem lotes. O número do lote é único dentro do produto. O
 * recebimento é o primeiro registro do histórico do lote.
 */
@Injectable()
export class CreateLotUseCase {
  constructor(
    @Inject(CHEMICAL_PRODUCT_REPOSITORY)
    private readonly products: ChemicalProductRepository,
    @Inject(LOT_REPOSITORY) private readonly lots: LotRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly users?: UserRepository,
  ) {}

  async execute(
    chemicalProductId: string,
    input: CreateLotInput,
    actor?: LotActor | null,
  ): Promise<Lot> {
    const product = await this.products.findById(chemicalProductId);

    if (!product) {
      throw new ResourceNotFoundError('Produto químico', chemicalProductId);
    }

    if (!product.canBeUsedInOperations()) {
      throw new BusinessRuleError(
        `Apenas produtos ativos podem receber lotes; o produto "${product.code}" está ${product.status}.`,
      );
    }

    const lotNumber = input.lotNumber.trim().toUpperCase();
    const existing = await this.lots.findByProductAndLotNumber(
      product.id,
      lotNumber,
    );

    if (existing) {
      throw new ConflictError(
        `Já existe o lote "${lotNumber}" registrado para o produto "${product.code}".`,
      );
    }

    const lot = Lot.create({
      chemicalProductId: product.id,
      lotNumber,
      quantity: input.quantity,
      unit: input.unit,
    });
    const who = await resolveLotActor(this.users, actor);

    return this.lots.create(lot, {
      movement: recordLotMovement(lot, {
        type: LotMovementType.RECEIVED,
        quantity: lot.quantity,
        description: `Lote recebido com ${lot.quantity} ${lot.unit}.`,
        ...who,
      }),
    });
  }
}
