import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { currentPrismaTransaction } from '@/shared/infrastructure/persistence/prisma/prisma-unit-of-work.js';
import type { Prisma } from '@/generated/prisma/client.js';
import type {
  ChemicalShipmentModel as PersistedChemicalShipment,
  UserModel as PersistedUser,
} from '@/generated/prisma/models.js';
import { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import type {
  ChemicalShipmentPage,
  ChemicalShipmentRepository,
  ChemicalShipmentSearchFilters,
} from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import type { StatusShipment } from '@/modules/chemical-shipment/domain/value-objects/chemical-shipment/status-shipment.vo.js';
import {
  ConflictError,
  DomainError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';

type PersistedChemicalShipmentWithRelations = PersistedChemicalShipment & {
  responsibleUser?: PersistedUser | null;
  lot?: { lotNumber: string } | null;
};

@Injectable()
export class PrismaChemicalShipmentRepository implements ChemicalShipmentRepository {
  private readonly logger = new Logger(PrismaChemicalShipmentRepository.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  /** Dentro de uma unidade de trabalho, lê e grava pela transação dela. */
  private get db(): Prisma.TransactionClient {
    return currentPrismaTransaction() ?? this.prismaService;
  }

  async create(chemicalShipment: ChemicalShipment): Promise<ChemicalShipment> {
    try {
      const createdChemicalShipment =
        await this.db.chemicalShipment.create({
          data: {
            id: chemicalShipment.id,
            code: chemicalShipment.code,
            createdAt: chemicalShipment.createdAt,
            updatedAt: chemicalShipment.updatedAt,
            status: chemicalShipment.status,
            productId: chemicalShipment.productId,
            quantityProduct: chemicalShipment.quantityProduct,
            unit: chemicalShipment.unit,
            origin: chemicalShipment.origin,
            destination: chemicalShipment.destination,
            entryDate: chemicalShipment.entryDate,
            responsibleUserId: chemicalShipment.responsibleUserId,
            documentsIds: chemicalShipment.documentsIds,
            lotId: chemicalShipment.lotId,
          },
          include: { lot: { select: { lotNumber: true } } },
        });

      return PrismaChemicalShipmentRepository.toDomain(createdChemicalShipment);
    } catch (error: unknown) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2002') {
        throw new ConflictError(
          `Já existe uma carga química cadastrada com o código "${chemicalShipment.code}".`,
        );
      }
      this.logger.error(
        `Erro ao persistir carga química no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async list(
    filters: ChemicalShipmentSearchFilters,
  ): Promise<ChemicalShipmentPage> {
    try {
      const page = Number(filters.page);
      const pageSize = Number(filters.pageSize);

      const where = {
        code: filters.code,
        status: filters.status,
        productId: filters.productId,
        responsibleUserId: filters.responsibleUserId,
        documentsIds: filters.documentsIds,
        deletedAt: null,
      };

      const [items, total] = await Promise.all([
        this.db.chemicalShipment.findMany({
          where,
          take: pageSize,
          skip: (page - 1) * pageSize,
          include: {
            responsibleUser: true,
            lot: { select: { lotNumber: true } },
          },
        }),
        this.db.chemicalShipment.count({
          where,
        }),
      ]);

      return {
        items: items.map((item) =>
          PrismaChemicalShipmentRepository.toDomain(item),
        ),
        total,
        page,
        pageSize,
      };
    } catch (error) {
      this.logger.error(
        `Erro ao consultar lista de cargas químicas no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async findById(id: string): Promise<ChemicalShipment | null> {
    try {
      const record = await this.db.chemicalShipment.findUnique({
        where: { id },
        include: {
          responsibleUser: true,
          lot: { select: { lotNumber: true } },
        },
      });

      return record ? PrismaChemicalShipmentRepository.toDomain(record) : null;
    } catch (error) {
      this.logger.error(
        `Erro ao buscar carga química por ID ${id} no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async findByCode(code: string): Promise<ChemicalShipment | null> {
    try {
      const record = await this.db.chemicalShipment.findFirst({
        where: { code, deletedAt: null },
        include: {
          responsibleUser: true,
          lot: { select: { lotNumber: true } },
        },
      });

      return record ? PrismaChemicalShipmentRepository.toDomain(record) : null;
    } catch (error) {
      this.logger.error(
        `Erro ao buscar carga química por código ${code} no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async update(
    chemicalShipment: ChemicalShipment,
    expectedPreviousStatus?: StatusShipment | StatusShipment[],
  ): Promise<ChemicalShipment> {
    try {
      if (expectedPreviousStatus !== undefined) {
        const allowedStatuses = Array.isArray(expectedPreviousStatus)
          ? expectedPreviousStatus
          : [expectedPreviousStatus];

        const result = await this.db.chemicalShipment.updateMany({
          where: {
            id: chemicalShipment.id,
            status: { in: allowedStatuses },
            deletedAt: null,
          },
          data: {
            code: chemicalShipment.code,
            updatedAt: chemicalShipment.updatedAt,
            status: chemicalShipment.status,
            productId: chemicalShipment.productId,
            quantityProduct: chemicalShipment.quantityProduct,
            unit: chemicalShipment.unit,
            origin: chemicalShipment.origin,
            destination: chemicalShipment.destination,
            entryDate: chemicalShipment.entryDate,
            responsibleUserId: chemicalShipment.responsibleUserId,
            documentsIds: chemicalShipment.documentsIds,
          },
        });

        if (result.count === 0) {
          const current = await this.db.chemicalShipment.findUnique({
            where: { id: chemicalShipment.id },
          });

          if (!current || current.deletedAt) {
            throw new ResourceNotFoundError('Carga Química', chemicalShipment.id);
          }

          throw new ConflictError(
            `Conflito de concorrência ao atualizar a carga química "${chemicalShipment.id}": status esperado era "${allowedStatuses.join(', ')}", mas o status atual no banco é "${current.status}". A transição foi rejeitada.`,
          );
        }

        const reloaded =
          await this.db.chemicalShipment.findUniqueOrThrow({
            where: { id: chemicalShipment.id },
            include: {
              responsibleUser: true,
              lot: { select: { lotNumber: true } },
            },
          });

        return PrismaChemicalShipmentRepository.toDomain(reloaded);
      }

      const updatedChemicalShipment =
        await this.db.chemicalShipment.update({
          where: { id: chemicalShipment.id },
          data: {
            id: chemicalShipment.id,
            code: chemicalShipment.code,
            createdAt: chemicalShipment.createdAt,
            updatedAt: chemicalShipment.updatedAt,
            status: chemicalShipment.status,
            productId: chemicalShipment.productId,
            quantityProduct: chemicalShipment.quantityProduct,
            unit: chemicalShipment.unit,
            origin: chemicalShipment.origin,
            destination: chemicalShipment.destination,
            entryDate: chemicalShipment.entryDate,
            responsibleUserId: chemicalShipment.responsibleUserId,
            documentsIds: chemicalShipment.documentsIds,
          },
          include: {
            responsibleUser: true,
            lot: { select: { lotNumber: true } },
          },
        });

      return PrismaChemicalShipmentRepository.toDomain(updatedChemicalShipment);
    } catch (error: unknown) {
      if (error instanceof DomainError) {
        throw error;
      }
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2002') {
        throw new ConflictError(
          `Já existe uma carga química cadastrada com o código "${chemicalShipment.code}".`,
        );
      }
      this.logger.error(
        `Erro ao persistir carga química no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.db.chemicalShipment.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });
    } catch (error) {
      this.logger.error(
        `Erro ao remover carga química no banco de dados: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  private static toDomain(
    chemicalShipment: PersistedChemicalShipmentWithRelations,
  ): ChemicalShipment {
    return ChemicalShipment.restore({
      id: chemicalShipment.id,
      code: chemicalShipment.code,
      createdAt: chemicalShipment.createdAt,
      updatedAt: chemicalShipment.updatedAt,
      status: chemicalShipment.status as unknown as StatusShipment,
      productId: chemicalShipment.productId,
      quantityProduct: chemicalShipment.quantityProduct,
      unit: chemicalShipment.unit,
      origin: chemicalShipment.origin,
      destination: chemicalShipment.destination,
      entryDate: chemicalShipment.entryDate,
      responsibleUserId: chemicalShipment.responsibleUserId,
      responsibleUser: chemicalShipment.responsibleUser
        ? User.restore({
            id: chemicalShipment.responsibleUser.id,
            name: chemicalShipment.responsibleUser.name,
            email: chemicalShipment.responsibleUser.email,
            passwordHash: chemicalShipment.responsibleUser.passwordHash,
            role: chemicalShipment.responsibleUser.role as UserRole,
            status: chemicalShipment.responsibleUser.status as UserStatus,
            lastLoginAt: chemicalShipment.responsibleUser.lastLoginAt,
            createdAt: chemicalShipment.responsibleUser.createdAt,
            updatedAt: chemicalShipment.responsibleUser.updatedAt,
          })
        : null,
      documentsIds: chemicalShipment.documentsIds,
      lotId: chemicalShipment.lotId,
      lotNumber: chemicalShipment.lot?.lotNumber ?? null,
      deletedAt: chemicalShipment.deletedAt ?? null,
    });
  }
}
