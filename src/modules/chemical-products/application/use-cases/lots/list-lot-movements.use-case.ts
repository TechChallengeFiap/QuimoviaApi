import { Inject, Injectable } from '@nestjs/common';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type {
  LotMovementPage,
  LotRepository,
} from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { loadLotOfProduct } from './load-lot-of-product.js';

export const DEFAULT_MOVEMENTS_PAGE = 1;
export const DEFAULT_MOVEMENTS_PAGE_SIZE = 20;

export interface ListLotMovementsInput {
  page?: number;
  pageSize?: number;
}

/**
 * Histórico de um lote, do registro mais recente ao mais antigo: recebimento,
 * mudanças de status e o que cada carga reservou, devolveu ou expediu.
 */
@Injectable()
export class ListLotMovementsUseCase {
  constructor(@Inject(LOT_REPOSITORY) private readonly lots: LotRepository) {}

  async execute(
    chemicalProductId: string,
    lotId: string,
    input: ListLotMovementsInput = {},
  ): Promise<LotMovementPage> {
    const lot = await loadLotOfProduct(this.lots, chemicalProductId, lotId);

    return this.lots.listMovements(lot.id, {
      page: input.page ?? DEFAULT_MOVEMENTS_PAGE,
      pageSize: input.pageSize ?? DEFAULT_MOVEMENTS_PAGE_SIZE,
    });
  }
}
