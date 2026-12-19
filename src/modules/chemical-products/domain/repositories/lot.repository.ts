import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import type { LotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';

export interface LotSearchFilters {
  status?: LotStatus;
  page: number;
  pageSize: number;
}

export interface LotPage {
  items: Lot[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LotMovementFilters {
  page: number;
  pageSize: number;
}

export interface LotMovementPage {
  items: LotMovement[];
  total: number;
  page: number;
  pageSize: number;
}

/** Estado do lote lido antes de uma alteração de saldo, para detectar escrita concorrente. */
export interface LotBalanceSnapshot {
  status: LotStatus;
  reservedQuantity: number;
  shippedQuantity: number;
}

export interface LotWriteOptions {
  /** Registro de histórico gravado junto com o lote, na mesma transação. */
  movement?: LotMovement;
  /**
   * Quando informado, a escrita só acontece se o lote ainda estiver neste
   * estado no banco. Se outra operação alterou o saldo no meio do caminho, a
   * escrita é recusada com ConflictError, para duas cargas não consumirem a
   * mesma quantidade.
   */
  expectedState?: LotBalanceSnapshot;
}

/**
 * Porta de persistência do agregado Lote.
 *
 * Lotes nunca são removidos fisicamente: o descarte é um status (DISPOSED),
 * para preservar a rastreabilidade exigida nas operações portuárias. O
 * histórico (LotMovement) só recebe inserções.
 */
export interface LotRepository {
  create(lot: Lot, options?: LotWriteOptions): Promise<Lot>;
  update(lot: Lot, options?: LotWriteOptions): Promise<Lot>;
  findById(id: string): Promise<Lot | null>;
  findByProductAndLotNumber(
    chemicalProductId: string,
    lotNumber: string,
  ): Promise<Lot | null>;
  listByProduct(
    chemicalProductId: string,
    filters: LotSearchFilters,
  ): Promise<LotPage>;
  /** Quantidade de lotes do produto que ainda não chegaram a um status final (RELEASED ou DISPOSED). */
  countOpenByProduct(chemicalProductId: string): Promise<number>;
  /** Histórico do lote, do registro mais recente ao mais antigo. */
  listMovements(
    lotId: string,
    filters: LotMovementFilters,
  ): Promise<LotMovementPage>;
  /** Tudo o que uma carga movimentou no lote, em ordem cronológica. */
  listMovementsByShipment(
    lotId: string,
    shipmentId: string,
  ): Promise<LotMovement[]>;
}

/** Token de injeção usado pelo Nest para resolver a implementação concreta. */
export const LOT_REPOSITORY = Symbol('LotRepository');
