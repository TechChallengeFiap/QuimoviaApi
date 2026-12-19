import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  CHEMICAL_SHIPMENT_REPOSITORY,
  type ChemicalShipmentRepository,
} from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import type { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';
import {
  AUDIT_LOG_RECORDER,
  type AuditLogRecorder,
} from '@/modules/audit-log/public/index.js';
import { LotAllocationService } from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from '@/shared/application/contracts/unit-of-work.contract.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';
import type { ChemicalShipmentActionActor } from '../create-chemical-shipment.use-case.js';
import { shipmentLotReference } from '../shipment-lot-reference.js';
import { recordShipmentStatusAudit } from './record-shipment-status-audit.helper.js';

@Injectable()
export class StartShipmentTransitUseCase {
  constructor(
    @Inject(CHEMICAL_SHIPMENT_REPOSITORY)
    private readonly chemicalShipments: ChemicalShipmentRepository,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository,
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
    actor?: ChemicalShipmentActionActor | null,
  ): Promise<ChemicalShipment> {
    const shipment = await this.chemicalShipments.findById(id);
    if (!shipment || shipment.deletedAt) {
      throw new ResourceNotFoundError('Carga Química', id);
    }

    const previousStatus = shipment.status;
    shipment.startTransit();

    const { lotId } = shipment;
    // Carga com lote: ao entrar em movimentação, a quantidade reservada sai do
    // saldo do lote. Se o lote não puder expedir (quarentena, vencido...), a
    // carga também não muda de status.
    const updated = lotId
      ? await this.unitOfWork.run(async () => {
          await this.lotAllocation.ship({
            lotId,
            shipment: shipmentLotReference(shipment),
            actor,
          });

          return this.chemicalShipments.update(shipment, previousStatus);
        })
      : await this.chemicalShipments.update(shipment, previousStatus);

    await recordShipmentStatusAudit({
      shipment: updated,
      from: previousStatus,
      actor,
      users: this.users,
      auditLogs: this.auditLogs,
    });

    return updated;
  }
}
