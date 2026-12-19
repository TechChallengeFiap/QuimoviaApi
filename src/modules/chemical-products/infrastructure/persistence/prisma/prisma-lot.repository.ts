import { Inject, Injectable } from '@nestjs/common';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import type { LotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';
import type {
  LotMovementFilters,
  LotMovementPage,
  LotPage,
  LotRepository,
  LotSearchFilters,
  LotWriteOptions,
} from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type { LotModel, LotMovementModel } from '@/generated/prisma/models.js';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { currentPrismaTransaction } from '@/shared/infrastructure/persistence/prisma/prisma-unit-of-work.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { ConflictError } from '@/shared/domain/errors/domain.error.js';

@Injectable()
export class PrismaLotRepository implements LotRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Dentro de uma unidade de trabalho, lê e grava pela transação dela. */
  private get db(): Prisma.TransactionClient {
    return currentPrismaTransaction() ?? this.prisma;
  }

  /** Lote e histórico são gravados juntos: na transação em andamento, ou em uma própria. */
  private atomically<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const transaction = currentPrismaTransaction();

    return transaction ? work(transaction) : this.prisma.$transaction(work);
  }

  async create(lot: Lot, options: LotWriteOptions = {}): Promise<Lot> {
    const record = await this.atomically(async (tx) => {
      const created = await tx.lot.create({
        data: {
          id: lot.id,
          chemicalProductId: lot.chemicalProductId,
          ...PrismaLotRepository.toPersistence(lot),
        },
      });

      if (options.movement) {
        await tx.lotMovement.create({
          data: PrismaLotRepository.movementToPersistence(options.movement),
        });
      }

      return created;
    });

    return PrismaLotRepository.toDomain(record);
  }

  /**
   * O lote e o registro de histórico são gravados na mesma transação: ou os
   * dois existem, ou nenhum. Com `expectedState`, a escrita só vale se o saldo
   * no banco ainda for o que o caso de uso leu.
   */
  async update(lot: Lot, options: LotWriteOptions = {}): Promise<Lot> {
    const { movement, expectedState } = options;

    const record = await this.atomically(async (tx) => {
      if (expectedState) {
        const result = await tx.lot.updateMany({
          where: {
            id: lot.id,
            status: expectedState.status,
            reservedQuantity: expectedState.reservedQuantity,
            shippedQuantity: expectedState.shippedQuantity,
          },
          data: PrismaLotRepository.toPersistence(lot),
        });

        if (result.count === 0) {
          throw new ConflictError(
            `O lote "${lot.lotNumber}" foi alterado por outra operação ao mesmo tempo. Tente novamente.`,
          );
        }
      } else {
        await tx.lot.update({
          where: { id: lot.id },
          data: PrismaLotRepository.toPersistence(lot),
        });
      }

      if (movement) {
        await tx.lotMovement.create({
          data: PrismaLotRepository.movementToPersistence(movement),
        });
      }

      return tx.lot.findUniqueOrThrow({ where: { id: lot.id } });
    });

    return PrismaLotRepository.toDomain(record);
  }

  async findById(id: string): Promise<Lot | null> {
    const record = await this.db.lot.findUnique({ where: { id } });

    return record ? PrismaLotRepository.toDomain(record) : null;
  }

  async findByProductAndLotNumber(
    chemicalProductId: string,
    lotNumber: string,
  ): Promise<Lot | null> {
    const record = await this.db.lot.findUnique({
      where: { chemicalProductId_lotNumber: { chemicalProductId, lotNumber } },
    });

    return record ? PrismaLotRepository.toDomain(record) : null;
  }

  async listByProduct(
    chemicalProductId: string,
    filters: LotSearchFilters,
  ): Promise<LotPage> {
    const where = {
      chemicalProductId,
      ...(filters.status ? { status: filters.status } : {}),
    };

    const [records, total] = await Promise.all([
      this.db.lot.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
      this.db.lot.count({ where }),
    ]);

    return {
      items: records.map((record) => PrismaLotRepository.toDomain(record)),
      total,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async countOpenByProduct(chemicalProductId: string): Promise<number> {
    return this.db.lot.count({
      where: {
        chemicalProductId,
        status: { notIn: [LotStatus.RELEASED, LotStatus.DISPOSED] },
      },
    });
  }

  async listMovements(
    lotId: string,
    filters: LotMovementFilters,
  ): Promise<LotMovementPage> {
    const where = { lotId };

    const [records, total] = await Promise.all([
      this.db.lotMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
      this.db.lotMovement.count({ where }),
    ]);

    return {
      items: records.map((record) =>
        PrismaLotRepository.movementToDomain(record),
      ),
      total,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async listMovementsByShipment(
    lotId: string,
    shipmentId: string,
  ): Promise<LotMovement[]> {
    const records = await this.db.lotMovement.findMany({
      where: { lotId, shipmentId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return records.map((record) =>
      PrismaLotRepository.movementToDomain(record),
    );
  }

  private static toPersistence(lot: Lot) {
    return {
      lotNumber: lot.lotNumber,
      quantity: lot.quantity,
      unit: lot.unit,
      reservedQuantity: lot.reservedQuantity,
      shippedQuantity: lot.shippedQuantity,
      status: lot.status,
      reservedForOperationId: lot.reservedForOperationId,
    };
  }

  /** As quantidades são DECIMAL no banco e chegam como Prisma.Decimal; o domínio usa number. */
  private static toDomain(record: LotModel): Lot {
    return Lot.restore({
      id: record.id,
      chemicalProductId: record.chemicalProductId,
      lotNumber: record.lotNumber,
      quantity: Number(record.quantity),
      unit: record.unit,
      reservedQuantity: Number(record.reservedQuantity),
      shippedQuantity: Number(record.shippedQuantity),
      status: record.status as LotStatus,
      reservedForOperationId: record.reservedForOperationId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  private static movementToPersistence(movement: LotMovement) {
    return {
      id: movement.id,
      lotId: movement.lotId,
      type: movement.type,
      quantity: movement.quantity,
      statusBefore: movement.statusBefore,
      statusAfter: movement.statusAfter,
      availableAfter: movement.availableAfter,
      shipmentId: movement.shipmentId,
      shipmentCode: movement.shipmentCode,
      actorId: movement.actorId,
      actorName: movement.actorName,
      description: movement.description,
      createdAt: movement.createdAt,
    };
  }

  private static movementToDomain(record: LotMovementModel): LotMovement {
    return {
      id: record.id,
      lotId: record.lotId,
      type: record.type as LotMovementType,
      quantity: record.quantity === null ? null : Number(record.quantity),
      statusBefore: record.statusBefore as LotStatus | null,
      statusAfter: record.statusAfter as LotStatus,
      availableAfter: Number(record.availableAfter),
      shipmentId: record.shipmentId,
      shipmentCode: record.shipmentCode,
      actorId: record.actorId,
      actorName: record.actorName,
      description: record.description,
      createdAt: record.createdAt,
    };
  }
}
