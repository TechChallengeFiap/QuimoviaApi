import { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import { CHEMICAL_SHIPMENT_REPOSITORY } from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';
import {
  CHEMICAL_PRODUCT_REPOSITORY,
  type ChemicalProductRepository,
} from '@/modules/chemical-products/domain/repositories/chemical-product.repository.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ChemicalShipmentRepository } from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import {
  AUDIT_LOG_RECORDER,
  type AuditLogRecorder,
} from '@/modules/audit-log/application/contracts/audit-log-recorder.contract.js';
import { AuditAction } from '@/modules/audit-log/domain/enums/audit-action.enum.js';
import { AuditedEntity } from '@/modules/audit-log/domain/enums/audited-entity.enum.js';
import type { ChemicalShipmentActionActor } from './create-chemical-shipment.use-case.js';
import { LotAllocationService } from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from '@/shared/application/contracts/unit-of-work.contract.js';
import { shipmentLotReference } from './shipment-lot-reference.js';

export interface UpdateChemicalShipmentInput {
  productId?: string;
  responsibleUserId?: string;
  documentsIds?: string;
  quantityProduct?: number;
  code?: string;
  unit?: string;
  origin?: string;
  destination?: string;
  entryDate?: Date | string;
  /** Aceito apenas para conferência: o lote é definido no registro e não pode ser trocado. */
  lotId?: string;
}

@Injectable()
export class UpdateChemicalShipmentUseCase {
  constructor(
    @Inject(CHEMICAL_SHIPMENT_REPOSITORY)
    private readonly chemicalShipments: ChemicalShipmentRepository,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository,
    @Inject(CHEMICAL_PRODUCT_REPOSITORY)
    private readonly chemicalProducts: ChemicalProductRepository,
    @Inject(LotAllocationService)
    private readonly lotAllocation: LotAllocationService,
    @Inject(UNIT_OF_WORK)
    private readonly unitOfWork: UnitOfWork,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(
    id: string,
    input: UpdateChemicalShipmentInput,
    actor?: ChemicalShipmentActionActor | null,
  ): Promise<ChemicalShipment> {
    const existingChemicalShipment = await this.chemicalShipments.findById(id);

    if (!existingChemicalShipment) {
      throw new ResourceNotFoundError('Carga Química', id);
    }

    const { lotId } = existingChemicalShipment;

    if (input.lotId !== undefined && input.lotId !== lotId) {
      throw new BusinessRuleError(
        'O lote da carga é definido no registro e não pode ser trocado. Cancele a carga e registre outra com o lote correto.',
      );
    }

    if (input.productId) {
      const product = await this.chemicalProducts.findById(input.productId);
      if (!product) {
        throw new ResourceNotFoundError('Produto Químico', input.productId);
      }

      if (!product.canBeUsedInOperations()) {
        throw new BusinessRuleError(
          'Um produto químico inativo não pode ser associado a uma carga química',
        );
      }

      existingChemicalShipment.changeProduct(input.productId);
    }

    if (input.responsibleUserId) {
      const user = await this.users.findById(input.responsibleUserId);
      if (!user) {
        throw new ResourceNotFoundError('Usuário', input.responsibleUserId);
      }

      existingChemicalShipment.changeResponsibleUser(input.responsibleUserId);
    }

    if (input.documentsIds !== undefined) {
      existingChemicalShipment.changeDocuments(input.documentsIds);
    }

    if (input.quantityProduct !== undefined) {
      existingChemicalShipment.changeQuantityProduct(input.quantityProduct);
    }

    if (input.code !== undefined) {
      const normalizedCode = input.code.trim();
      if (normalizedCode && normalizedCode !== existingChemicalShipment.code) {
        const existingWithCode =
          await this.chemicalShipments.findByCode(normalizedCode);
        if (existingWithCode && existingWithCode.id !== existingChemicalShipment.id) {
          throw new ConflictError(
            `Já existe uma carga química cadastrada com o código "${normalizedCode}".`,
          );
        }
      }
      existingChemicalShipment.changeCode(input.code);
    }

    if (input.unit !== undefined) {
      existingChemicalShipment.changeUnit(input.unit);
    }

    if (input.origin !== undefined) {
      existingChemicalShipment.changeOrigin(input.origin);
    }

    if (input.destination !== undefined) {
      existingChemicalShipment.changeDestination(input.destination);
    }

    if (input.entryDate !== undefined) {
      existingChemicalShipment.changeEntryDate(input.entryDate);
    }

    // Carga com lote: se o produto, a unidade ou a quantidade mudaram, a reserva
    // no lote é conferida e ajustada para a nova quantidade (reservando a
    // diferença ou devolvendo o excedente) junto com a alteração da carga.
    const affectsLot =
      input.productId !== undefined ||
      input.unit !== undefined ||
      input.quantityProduct !== undefined;

    const updated =
      lotId && affectsLot
        ? await this.unitOfWork.run(async () => {
            await this.lotAllocation.adjustReservation({
              lotId,
              shipment: shipmentLotReference(existingChemicalShipment),
              quantity: existingChemicalShipment.quantityProduct,
              actor,
            });

            return this.chemicalShipments.update(existingChemicalShipment);
          })
        : await this.chemicalShipments.update(existingChemicalShipment);

    if (this.auditLogs) {
      let actorName = actor?.name;
      if (!actorName && actor?.id) {
        const user = await this.users.findById(actor.id);
        actorName = user?.name;
      }
      const actorId = actor?.id ?? updated.responsibleUserId;
      const resolvedActorName = actorName ?? 'Operador';

      const action = AuditAction.UPDATED;
      const description = `Usuário "${resolvedActorName}" atualizou a carga química "${updated.id}"`;

      await this.auditLogs.record({
        entityType: AuditedEntity.CHEMICAL_SHIPMENT,
        entityId: updated.id,
        actorId,
        actorName: resolvedActorName,
        action,
        description,
        details: {
          code: updated.code,
          status: updated.status,
          quantity: updated.quantityProduct,
          unit: updated.unit,
          origin: updated.origin,
          destination: updated.destination,
        },
      });
    }

    return updated;
  }
}
