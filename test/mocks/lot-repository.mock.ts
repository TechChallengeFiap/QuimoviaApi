import type { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import type { LotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import type {
  LotMovementFilters,
  LotMovementPage,
  LotPage,
  LotRepository,
  LotSearchFilters,
  LotWriteOptions,
} from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { ConflictError } from '@/shared/domain/errors/domain.error.js';

/** Implementação em memória de LotRepository, para uso nos testes. */
export class LotRepositoryMock implements LotRepository {
  private readonly lots = new Map<string, Lot>();
  /** Histórico gravado, na ordem em que foi registrado. */
  readonly movements: LotMovement[] = [];
  /** Quantas das próximas escritas com `expectedState` devem falhar por concorrência. */
  conflictsToSimulate = 0;

  async create(lot: Lot, options: LotWriteOptions = {}): Promise<Lot> {
    this.lots.set(lot.id, lot);
    this.remember(options);
    return lot;
  }

  async update(lot: Lot, options: LotWriteOptions = {}): Promise<Lot> {
    if (options.expectedState && this.conflictsToSimulate > 0) {
      this.conflictsToSimulate -= 1;
      throw new ConflictError(
        `O lote "${lot.lotNumber}" foi alterado por outra operação ao mesmo tempo. Tente novamente.`,
      );
    }

    this.lots.set(lot.id, lot);
    this.remember(options);
    return lot;
  }

  async findById(id: string): Promise<Lot | null> {
    return this.lots.get(id) ?? null;
  }

  async findByProductAndLotNumber(
    chemicalProductId: string,
    lotNumber: string,
  ): Promise<Lot | null> {
    return (
      [...this.lots.values()].find(
        (lot) =>
          lot.chemicalProductId === chemicalProductId &&
          lot.lotNumber === lotNumber,
      ) ?? null
    );
  }

  async listByProduct(
    chemicalProductId: string,
    filters: LotSearchFilters,
  ): Promise<LotPage> {
    let items = [...this.lots.values()].filter(
      (lot) => lot.chemicalProductId === chemicalProductId,
    );

    if (filters.status) {
      items = items.filter((lot) => lot.status === filters.status);
    }

    const total = items.length;
    const start = (filters.page - 1) * filters.pageSize;

    return {
      items: items.slice(start, start + filters.pageSize),
      total,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async countOpenByProduct(chemicalProductId: string): Promise<number> {
    return [...this.lots.values()].filter(
      (lot) => lot.chemicalProductId === chemicalProductId && !lot.isTerminal(),
    ).length;
  }

  async listMovements(
    lotId: string,
    filters: LotMovementFilters,
  ): Promise<LotMovementPage> {
    // Do mais recente ao mais antigo, como no banco.
    const items = this.movements
      .filter((movement) => movement.lotId === lotId)
      .reverse();
    const start = (filters.page - 1) * filters.pageSize;

    return {
      items: items.slice(start, start + filters.pageSize),
      total: items.length,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async listMovementsByShipment(
    lotId: string,
    shipmentId: string,
  ): Promise<LotMovement[]> {
    return this.movements.filter(
      (movement) =>
        movement.lotId === lotId && movement.shipmentId === shipmentId,
    );
  }

  private remember(options: LotWriteOptions): void {
    if (options.movement) {
      this.movements.push(options.movement);
    }
  }
}
