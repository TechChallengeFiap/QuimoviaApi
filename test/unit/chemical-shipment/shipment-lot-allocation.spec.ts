import { beforeEach, describe, expect, it } from '@jest/globals';
import { LotAllocationService } from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import { ChemicalProduct } from '@/modules/chemical-products/domain/entities/chemical-product.entity.js';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';
import { ProductPhysicalState } from '@/modules/chemical-products/domain/enums/product-physical-state.enum.js';
import { ProductRiskClass } from '@/modules/chemical-products/domain/enums/product-risk-class.enum.js';
import { ProductStatus } from '@/modules/chemical-products/domain/enums/product-status.enum.js';
import { CreateChemicalShipmentUseCase } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/create-chemical-shipment.use-case.js';
import { DeleteChemicalShipmentUseCase } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/delete-chemical-shipment.use-case.js';
import { UpdateChemicalShipmentUseCase } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/update-chemical-shipment.use-case.js';
import {
  CancelChemicalShipmentUseCase,
  CompleteChemicalShipmentUseCase,
  ReleaseChemicalShipmentUseCase,
  SendShipmentToInspectionUseCase,
  StartShipmentAnalysisUseCase,
  StartShipmentTransitUseCase,
} from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/status/index.js';
import type { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import { StatusShipment } from '@/modules/chemical-shipment/domain/value-objects/chemical-shipment/status-shipment.vo.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { AuditLogRecorderMock } from '../../mocks/audit-log-recorder.mock.js';
import { ChemicalProductRepositoryMock } from '../../mocks/chemical-product-repository.mock.js';
import { ChemicalShipmentMock } from '../../mocks/chemical-shipment.mock.js';
import { LotRepositoryMock } from '../../mocks/lot-repository.mock.js';
import { ShipmentDocumentationCheckerMock } from '../../mocks/shipment-documentation-checker.mock.js';
import { UnitOfWorkMock } from '../../mocks/unit-of-work.mock.js';
import { UserRepositoryMock } from '../../mocks/user-repository.mock.js';

describe('Cargas movimentando o saldo dos lotes', () => {
  let shipments: ChemicalShipmentMock;
  let users: UserRepositoryMock;
  let products: ChemicalProductRepositoryMock;
  let lots: LotRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let auditLogs: AuditLogRecorderMock;
  let docChecker: ShipmentDocumentationCheckerMock;
  let lotAllocation: LotAllocationService;

  let createShipment: CreateChemicalShipmentUseCase;
  let updateShipment: UpdateChemicalShipmentUseCase;
  let deleteShipment: DeleteChemicalShipmentUseCase;
  let startAnalysis: StartShipmentAnalysisUseCase;
  let sendToInspection: SendShipmentToInspectionUseCase;
  let release: ReleaseChemicalShipmentUseCase;
  let startTransit: StartShipmentTransitUseCase;
  let complete: CompleteChemicalShipmentUseCase;
  let cancel: CancelChemicalShipmentUseCase;

  let operator: User;
  let product: ChemicalProduct;
  let otherProduct: ChemicalProduct;
  let lot: Lot;

  beforeEach(async () => {
    shipments = new ChemicalShipmentMock();
    users = new UserRepositoryMock();
    products = new ChemicalProductRepositoryMock();
    lots = new LotRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    auditLogs = new AuditLogRecorderMock();
    docChecker = new ShipmentDocumentationCheckerMock();
    lotAllocation = new LotAllocationService(lots, users);

    createShipment = new CreateChemicalShipmentUseCase(
      shipments,
      users,
      products,
      lotAllocation,
      unitOfWork,
      auditLogs,
    );
    updateShipment = new UpdateChemicalShipmentUseCase(
      shipments,
      users,
      products,
      lotAllocation,
      unitOfWork,
      auditLogs,
    );
    deleteShipment = new DeleteChemicalShipmentUseCase(
      shipments,
      lotAllocation,
      unitOfWork,
      users,
      auditLogs,
    );
    startAnalysis = new StartShipmentAnalysisUseCase(
      shipments,
      users,
      auditLogs,
    );
    sendToInspection = new SendShipmentToInspectionUseCase(
      shipments,
      users,
      auditLogs,
    );
    release = new ReleaseChemicalShipmentUseCase(
      shipments,
      docChecker,
      users,
      lotAllocation,
      auditLogs,
    );
    startTransit = new StartShipmentTransitUseCase(
      shipments,
      users,
      lotAllocation,
      unitOfWork,
      auditLogs,
    );
    complete = new CompleteChemicalShipmentUseCase(shipments, users, auditLogs);
    cancel = new CancelChemicalShipmentUseCase(
      shipments,
      users,
      lotAllocation,
      unitOfWork,
      auditLogs,
    );

    operator = await users.create(
      User.create({
        name: 'Maria Operadora',
        email: 'maria@quimovia.com',
        passwordHash: 'hash',
        role: UserRole.PORT_OPERATOR,
      }),
    );
    product = await registerProduct('H2SO4-98');
    otherProduct = await registerProduct('NH3-01');
    lot = await registerAvailableLot(product.id, 'L1', 100);
  });

  async function registerProduct(code: string): Promise<ChemicalProduct> {
    return products.create(
      ChemicalProduct.create({
        code,
        technicalName: `Produto ${code}`,
        unNumber: '1830',
        riskClass: ProductRiskClass.CORROSIVE_SUBSTANCES,
        physicalState: ProductPhysicalState.LIQUID,
        responsibleUserId: operator.id,
        status: ProductStatus.ACTIVE,
      }),
    );
  }

  async function registerAvailableLot(
    productId: string,
    lotNumber: string,
    quantity: number,
    unit = 'kg',
  ): Promise<Lot> {
    const created = Lot.create({
      chemicalProductId: productId,
      lotNumber,
      quantity,
      unit,
    });
    created.startInspection();
    created.approve();
    return lots.create(created);
  }

  async function registerShipment(
    quantityProduct: number,
    override: {
      lotId?: string;
      code?: string;
      unit?: string;
      productId?: string;
    } = {},
  ): Promise<ChemicalShipment> {
    return createShipment.execute(
      {
        productId: override.productId ?? product.id,
        responsibleUserId: operator.id,
        documentsIds: 'DOC-1',
        quantityProduct,
        unit: override.unit ?? 'kg',
        code: override.code,
        lotId: 'lotId' in override ? override.lotId : lot.id,
      },
      { id: operator.id },
    );
  }

  /** Leva a carga de Registrada até Liberada. */
  async function approve(shipment: ChemicalShipment): Promise<void> {
    docChecker.markAsDocumented(shipment.id);
    await startAnalysis.execute(shipment.id);
    await sendToInspection.execute(shipment.id);
    await release.execute(shipment.id);
  }

  async function currentLot(): Promise<Lot> {
    return (await lots.findById(lot.id))!;
  }

  function movementsOf(shipment: ChemicalShipment) {
    return lots.movements
      .filter((movement) => movement.shipmentId === shipment.id)
      .map((movement) => [
        movement.type,
        movement.quantity,
        movement.availableAfter,
      ]);
  }

  describe('registro', () => {
    it('reserva a quantidade no lote e guarda o lote na carga', async () => {
      const shipment = await registerShipment(40, { code: 'CARGO-A' });

      expect(shipment.lotId).toBe(lot.id);
      expect(shipment.status).toBe(StatusShipment.REGISTERED);

      const updatedLot = await currentLot();
      expect(updatedLot.reservedQuantity).toBe(40);
      expect(updatedLot.availableQuantity).toBe(60);
      expect(updatedLot.status).toBe(LotStatus.AVAILABLE);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.RESERVED,
        quantity: 40,
        shipmentId: shipment.id,
        shipmentCode: 'CARGO-A',
        actorName: 'Maria Operadora',
      });
      expect(unitOfWork.runs).toBe(1);
    });

    it('a carga que pega todo o saldo deixa o lote reservado para ela', async () => {
      const shipment = await registerShipment(100, { code: 'CARGO-A' });

      const updatedLot = await currentLot();
      expect(updatedLot.status).toBe(LotStatus.RESERVED);
      expect(updatedLot.reservedForOperationId).toBe(shipment.code);
    });

    it('duas cargas dividem o mesmo lote até o limite do saldo', async () => {
      await registerShipment(60);
      await registerShipment(40);

      await expect(registerShipment(1)).rejects.toThrow(BusinessRuleError);
      expect((await currentLot()).reservedQuantity).toBe(100);
      expect((await shipments.list({ page: 1, pageSize: 10 })).total).toBe(2);
    });

    it('não registra a carga quando a quantidade é maior que o saldo do lote', async () => {
      await expect(registerShipment(100.5)).rejects.toThrow(
        /Quantidade indisponível/,
      );

      expect((await shipments.list({ page: 1, pageSize: 10 })).total).toBe(0);
      expect((await currentLot()).reservedQuantity).toBe(0);
      expect(auditLogs.logs).toHaveLength(0);
    });

    it('não registra a carga com lote vencido, em quarentena ou ainda em conferência', async () => {
      const quarantined = await registerAvailableLot(product.id, 'L-QUAR', 50);
      quarantined.quarantine();
      const expired = await registerAvailableLot(product.id, 'L-EXP', 50);
      expired.expire();
      const received = await lots.create(
        Lot.create({
          chemicalProductId: product.id,
          lotNumber: 'L-NEW',
          quantity: 50,
        }),
      );

      await expect(
        registerShipment(10, { lotId: quarantined.id }),
      ).rejects.toThrow(/QUARANTINED/);
      await expect(registerShipment(10, { lotId: expired.id })).rejects.toThrow(
        /EXPIRED/,
      );
      await expect(
        registerShipment(10, { lotId: received.id }),
      ).rejects.toThrow(/RECEIVED/);
      expect((await shipments.list({ page: 1, pageSize: 10 })).total).toBe(0);
    });

    it('não registra a carga com lote inexistente, de outro produto ou em outra unidade', async () => {
      const lotOfOtherProduct = await registerAvailableLot(
        otherProduct.id,
        'L-OTHER',
        50,
      );

      await expect(registerShipment(10, { lotId: 'nope' })).rejects.toThrow(
        ResourceNotFoundError,
      );
      await expect(
        registerShipment(10, { lotId: lotOfOtherProduct.id }),
      ).rejects.toThrow(/não pertence ao produto químico da carga/);
      await expect(registerShipment(10, { unit: 't' })).rejects.toThrow(
        /unidade de medida/,
      );
      expect((await shipments.list({ page: 1, pageSize: 10 })).total).toBe(0);
    });

    it('continua aceitando carga sem lote, sem mexer em nenhum saldo', async () => {
      const shipment = await registerShipment(500, { lotId: undefined });

      expect(shipment.lotId).toBeNull();
      expect((await currentLot()).reservedQuantity).toBe(0);
      expect(lots.movements).toHaveLength(0);
      expect(unitOfWork.runs).toBe(0);
    });

    it('recusa o registro se outra carga consumiu o saldo no mesmo instante', async () => {
      lots.conflictsToSimulate = 1;

      await expect(registerShipment(40)).rejects.toThrow(ConflictError);
      expect((await shipments.list({ page: 1, pageSize: 10 })).total).toBe(0);
    });
  });

  describe('ciclo de vida', () => {
    it('análise, inspeção e liberação mantêm a quantidade reservada', async () => {
      const shipment = await registerShipment(40);

      await approve(shipment);

      const updatedLot = await currentLot();
      expect(updatedLot.reservedQuantity).toBe(40);
      expect(updatedLot.shippedQuantity).toBe(0);
      expect(movementsOf(shipment)).toEqual([
        [LotMovementType.RESERVED, 40, 60],
      ]);
    });

    it('ao entrar em movimentação, a quantidade sai do saldo do lote', async () => {
      const shipment = await registerShipment(40);
      await approve(shipment);

      const moving = await startTransit.execute(shipment.id, {
        id: operator.id,
      });

      expect(moving.status).toBe(StatusShipment.IN_TRANSIT);
      const updatedLot = await currentLot();
      expect(updatedLot.reservedQuantity).toBe(0);
      expect(updatedLot.shippedQuantity).toBe(40);
      expect(updatedLot.availableQuantity).toBe(60);
      expect(movementsOf(shipment)).toEqual([
        [LotMovementType.RESERVED, 40, 60],
        [LotMovementType.SHIPPED, 40, 60],
      ]);
    });

    it('a conclusão da carga não mexe mais no lote', async () => {
      const shipment = await registerShipment(40);
      await approve(shipment);
      await startTransit.execute(shipment.id);
      const before = lots.movements.length;

      await complete.execute(shipment.id);

      expect(lots.movements).toHaveLength(before);
      expect((await currentLot()).shippedQuantity).toBe(40);
    });

    it('quando a última carga sai com o que restava, o lote chega a RELEASED', async () => {
      const first = await registerShipment(60);
      const second = await registerShipment(40);
      await approve(first);
      await approve(second);

      await startTransit.execute(first.id);
      expect((await currentLot()).status).toBe(LotStatus.RESERVED);

      await startTransit.execute(second.id);

      const updatedLot = await currentLot();
      expect(updatedLot.status).toBe(LotStatus.RELEASED);
      expect(updatedLot.shippedQuantity).toBe(100);
    });

    it('o cancelamento devolve a quantidade ao lote, em qualquer etapa antes da saída', async () => {
      const registered = await registerShipment(30);
      const approved = await registerShipment(20);
      await approve(approved);

      await cancel.execute(registered.id, { id: operator.id });
      expect((await currentLot()).reservedQuantity).toBe(20);

      await cancel.execute(approved.id);

      const updatedLot = await currentLot();
      expect(updatedLot.reservedQuantity).toBe(0);
      expect(updatedLot.availableQuantity).toBe(100);
      expect(movementsOf(registered)).toEqual([
        [LotMovementType.RESERVED, 30, 70],
        [LotMovementType.RETURNED, 30, 80],
      ]);
      expect(lots.movements.at(-1)?.description).toBe(
        `Devolução de 20 kg ao lote: carga ${approved.code} cancelada.`,
      );
    });

    it('o cancelamento da carga que tinha esgotado o lote o deixa disponível de novo', async () => {
      const shipment = await registerShipment(100);
      expect((await currentLot()).status).toBe(LotStatus.RESERVED);

      await cancel.execute(shipment.id);

      const updatedLot = await currentLot();
      expect(updatedLot.status).toBe(LotStatus.AVAILABLE);
      expect(updatedLot.availableQuantity).toBe(100);
    });

    it('a quantidade devolvida pode ser reservada por outra carga', async () => {
      const first = await registerShipment(100);
      await cancel.execute(first.id);

      const second = await registerShipment(100);

      expect((await currentLot()).reservedForOperationId).toBe(second.code);
    });

    it('cancelar duas vezes não devolve a quantidade em dobro', async () => {
      const shipment = await registerShipment(30);
      await registerShipment(50);
      await cancel.execute(shipment.id);

      await expect(cancel.execute(shipment.id)).rejects.toThrow(
        BusinessRuleError,
      );

      expect((await currentLot()).reservedQuantity).toBe(50);
    });
  });

  describe('lote que deixou de estar em condições depois da reserva', () => {
    it('a carga não é liberada com o lote em quarentena', async () => {
      const shipment = await registerShipment(40);
      docChecker.markAsDocumented(shipment.id);
      await startAnalysis.execute(shipment.id);
      await sendToInspection.execute(shipment.id);

      const quarantined = await currentLot();
      quarantined.quarantine();
      await lots.update(quarantined);

      await expect(release.execute(shipment.id)).rejects.toThrow(/QUARANTINED/);
      expect(auditLogs.findLastByEntity(shipment.id)?.details).toMatchObject({
        to: StatusShipment.INSPECTION,
      });
    });

    it('a carga liberada não entra em movimentação se o lote venceu, e nada sai do saldo', async () => {
      const shipment = await registerShipment(40);
      await approve(shipment);

      const expired = await currentLot();
      expired.expire();
      await lots.update(expired);
      const before = lots.movements.length;

      await expect(startTransit.execute(shipment.id)).rejects.toThrow(
        /EXPIRED/,
      );

      const updatedLot = await currentLot();
      expect(updatedLot.shippedQuantity).toBe(0);
      expect(updatedLot.reservedQuantity).toBe(40);
      expect(lots.movements).toHaveLength(before);
      expect(auditLogs.findLastByEntity(shipment.id)?.details).toMatchObject({
        to: StatusShipment.APPROVED,
      });
    });

    it('depois que o lote sai da quarentena, a carga segue normalmente', async () => {
      const shipment = await registerShipment(40);
      const quarantined = await currentLot();
      quarantined.quarantine();
      await lots.update(quarantined);
      const released = await currentLot();
      released.releaseFromQuarantine();
      await lots.update(released);

      await approve(shipment);
      await startTransit.execute(shipment.id);

      expect((await currentLot()).shippedQuantity).toBe(40);
    });

    it('a carga de um lote vencido ainda pode ser cancelada, e a quantidade volta ao lote', async () => {
      const shipment = await registerShipment(40);
      const expired = await currentLot();
      expired.expire();
      await lots.update(expired);

      await cancel.execute(shipment.id);

      const updatedLot = await currentLot();
      expect(updatedLot.status).toBe(LotStatus.EXPIRED);
      expect(updatedLot.reservedQuantity).toBe(0);
    });
  });

  describe('alteração da carga', () => {
    it('aumentar a quantidade reserva a diferença', async () => {
      const shipment = await registerShipment(40);

      const updated = await updateShipment.execute(shipment.id, {
        quantityProduct: 70,
      });

      expect(updated.quantityProduct).toBe(70);
      expect((await currentLot()).reservedQuantity).toBe(70);
      expect(movementsOf(shipment)).toEqual([
        [LotMovementType.RESERVED, 40, 60],
        [LotMovementType.RESERVED, 30, 30],
      ]);
    });

    it('diminuir a quantidade devolve o excedente', async () => {
      const shipment = await registerShipment(40);

      await updateShipment.execute(shipment.id, { quantityProduct: 15 });

      expect((await currentLot()).reservedQuantity).toBe(15);
      expect(movementsOf(shipment)).toEqual([
        [LotMovementType.RESERVED, 40, 60],
        [LotMovementType.RETURNED, 25, 85],
      ]);
    });

    it('não aumenta além do saldo do lote', async () => {
      const shipment = await registerShipment(40);
      await registerShipment(50);

      await expect(
        updateShipment.execute(shipment.id, { quantityProduct: 51 }),
      ).rejects.toThrow(/Quantidade indisponível/);
      expect((await currentLot()).reservedQuantity).toBe(90);
    });

    it('não permite trocar o lote de uma carga', async () => {
      const shipment = await registerShipment(40);
      const otherLot = await registerAvailableLot(product.id, 'L2', 100);

      await expect(
        updateShipment.execute(shipment.id, { lotId: otherLot.id }),
      ).rejects.toThrow(/não pode ser trocado/);
      // Reenviar o mesmo lote (o formulário manda todos os campos) é aceito.
      await updateShipment.execute(shipment.id, {
        lotId: lot.id,
        destination: 'Terminal Mauá',
      });
      expect((await currentLot()).reservedQuantity).toBe(40);
    });

    it('não permite trocar o produto de uma carga com lote', async () => {
      const shipment = await registerShipment(40);

      await expect(
        updateShipment.execute(shipment.id, { productId: otherProduct.id }),
      ).rejects.toThrow(/não pertence ao produto/);
      expect((await currentLot()).reservedQuantity).toBe(40);
      expect(movementsOf(shipment)).toHaveLength(1);
    });

    it('não permite trocar a unidade de uma carga com lote', async () => {
      const shipment = await registerShipment(40);

      await expect(
        updateShipment.execute(shipment.id, { unit: 't' }),
      ).rejects.toThrow(/unidade de medida/);
      expect((await currentLot()).reservedQuantity).toBe(40);
    });

    it('alterar origem ou destino não gera movimentação no lote', async () => {
      const shipment = await registerShipment(40);
      const before = lots.movements.length;

      await updateShipment.execute(shipment.id, {
        destination: 'Terminal Mauá',
      });

      expect(lots.movements).toHaveLength(before);
    });
  });

  describe('remoção da carga', () => {
    it('devolve ao lote o que a carga ainda tinha reservado', async () => {
      const shipment = await registerShipment(40);

      await deleteShipment.execute(shipment.id, { id: operator.id });

      expect((await currentLot()).reservedQuantity).toBe(0);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.RETURNED,
        quantity: 40,
        description: `Devolução de 40 kg ao lote: carga ${shipment.code} removida.`,
      });
    });

    it('não devolve nada se a carga já foi cancelada ou já saiu', async () => {
      const cancelled = await registerShipment(30);
      await cancel.execute(cancelled.id);
      const shipped = await registerShipment(20);
      await approve(shipped);
      await startTransit.execute(shipped.id);
      const before = lots.movements.length;

      await deleteShipment.execute(cancelled.id);
      await deleteShipment.execute(shipped.id);

      expect(lots.movements).toHaveLength(before);
      const updatedLot = await currentLot();
      expect(updatedLot.shippedQuantity).toBe(20);
      expect(updatedLot.availableQuantity).toBe(80);
    });
  });
});
