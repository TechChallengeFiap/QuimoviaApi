import { ListShipmentStatusHistoryUseCase } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/status/list-shipment-status-history.use-case.js';
import { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import {
  AuditAction,
  AuditedEntity,
  AuditLogEntry,
} from '@/modules/audit-log/public/index.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';
import { AuditLogRepositoryMock } from '../../mocks/audit-log-repository.mock.js';
import { ChemicalShipmentMock } from '../../mocks/chemical-shipment.mock.js';

describe('ListShipmentStatusHistoryUseCase', () => {
  const shipments = new ChemicalShipmentMock();
  const auditLogs = new AuditLogRepositoryMock();
  const useCase = new ListShipmentStatusHistoryUseCase(shipments, auditLogs);

  it('devolve do mais antigo ao mais recente, mesmo que a auditoria venha invertida', async () => {
    const shipment = await shipments.create(
      ChemicalShipment.create({
        productId: 'produto-1',
        responsibleUserId: 'usuario-1',
        documentsIds: 'DOC-1',
        quantityProduct: 10,
      }),
    );
    const entry = (
      action: AuditAction,
      day: number,
      details: Record<string, unknown> | null,
    ) =>
      AuditLogEntry.restore({
        id: `log-${day}`,
        entityType: AuditedEntity.CHEMICAL_SHIPMENT,
        entityId: shipment.id,
        actorId: 'usuario-1',
        actorName: 'Maria',
        action,
        description: 'registro',
        details,
        createdAt: new Date(Date.UTC(2026, 11, day)),
      });
    auditLogs.entries.push(
      entry(AuditAction.STATUS_CHANGED, 2, {
        from: 'REGISTERED',
        to: 'ANALYZING',
      }),
      entry(AuditAction.CREATED, 1, null),
    );

    await expect(useCase.execute(shipment.id)).resolves.toEqual([
      {
        from: null,
        to: 'REGISTERED',
        actorName: 'Maria',
        changedAt: new Date(Date.UTC(2026, 11, 1)),
      },
      {
        from: 'REGISTERED',
        to: 'ANALYZING',
        actorName: 'Maria',
        changedAt: new Date(Date.UTC(2026, 11, 2)),
      },
    ]);
  });

  it('recusa uma carga inexistente', async () => {
    await expect(useCase.execute('nao-existe')).rejects.toBeInstanceOf(
      ResourceNotFoundError,
    );
  });
});
