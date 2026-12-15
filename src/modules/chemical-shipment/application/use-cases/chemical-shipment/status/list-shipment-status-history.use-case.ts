import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  AUDIT_LOG_REPOSITORY,
  AuditAction,
  AuditedEntity,
  type AuditLogEntry,
  type AuditLogRepository,
} from '@/modules/audit-log/public/index.js';
import { CHEMICAL_SHIPMENT_REPOSITORY } from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import type { ChemicalShipmentRepository } from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import { StatusShipment } from '@/modules/chemical-shipment/domain/value-objects/chemical-shipment/status-shipment.vo.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';

export interface ShipmentStatusChange {
  /** Nulo no registro da carga, que é o primeiro status. */
  from: StatusShipment | null;
  to: StatusShipment;
  actorName: string;
  changedAt: Date;
}

/**
 * Nenhum status se repete nas transições permitidas, então uma carga tem no
 * máximo um registro por status: uma página basta para o histórico inteiro.
 */
const HISTORY_PAGE_SIZE = 100;

/**
 * Histórico de status de uma carga, do registro ao status atual, lido da
 * auditoria. Cargas anteriores à auditoria podem não ter os primeiros registros.
 */
@Injectable()
export class ListShipmentStatusHistoryUseCase {
  constructor(
    @Inject(CHEMICAL_SHIPMENT_REPOSITORY)
    private readonly chemicalShipments: ChemicalShipmentRepository,
    @Optional()
    @Inject(AUDIT_LOG_REPOSITORY)
    private readonly auditLogs?: AuditLogRepository,
  ) {}

  async execute(shipmentId: string): Promise<ShipmentStatusChange[]> {
    const shipment = await this.chemicalShipments.findById(shipmentId);

    if (!shipment) {
      throw new ResourceNotFoundError('Carga Química', shipmentId);
    }

    // Como nos outros casos de uso, o módulo funciona sem a auditoria: sem ela, não há histórico.
    if (!this.auditLogs) {
      return [];
    }

    const { items } = await this.auditLogs.list({
      entityType: AuditedEntity.CHEMICAL_SHIPMENT,
      entityId: shipment.id,
      actions: [AuditAction.CREATED, AuditAction.STATUS_CHANGED],
      page: 1,
      pageSize: HISTORY_PAGE_SIZE,
    });

    return items
      .map((entry) => ListShipmentStatusHistoryUseCase.toStatusChange(entry))
      .toSorted((a, b) => a.changedAt.getTime() - b.changedAt.getTime());
  }

  private static toStatusChange(entry: AuditLogEntry): ShipmentStatusChange {
    const isRegistration = entry.action === AuditAction.CREATED;

    return {
      from: isRegistration ? null : (entry.details?.from as StatusShipment),
      to: isRegistration
        ? StatusShipment.REGISTERED
        : (entry.details?.to as StatusShipment),
      actorName: entry.actorName,
      changedAt: entry.createdAt,
    };
  }
}
