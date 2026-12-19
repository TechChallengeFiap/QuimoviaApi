import {
  LotAllocationService,
  type ShipmentLotReference,
} from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { LotRepositoryMock } from '../../../mocks/lot-repository.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

const PRODUCT_ID = 'product-001';

function shipmentRef(
  override: Partial<ShipmentLotReference> = {},
): ShipmentLotReference {
  return {
    id: 'shipment-1',
    code: 'CARGO-1',
    productId: PRODUCT_ID,
    unit: 'kg',
    ...override,
  };
}

describe('LotAllocationService', () => {
  let lots: LotRepositoryMock;
  let users: UserRepositoryMock;
  let service: LotAllocationService;
  let operator: User;

  beforeEach(async () => {
    lots = new LotRepositoryMock();
    users = new UserRepositoryMock();
    service = new LotAllocationService(lots, users);
    operator = await users.create(
      User.create({
        name: 'Maria Operadora',
        email: 'maria@quimovia.com',
        passwordHash: 'hash',
        role: UserRole.PORT_OPERATOR,
      }),
    );
  });

  async function registerAvailableLot(
    quantity = 100,
    unit = 'kg',
  ): Promise<Lot> {
    const lot = Lot.create({
      chemicalProductId: PRODUCT_ID,
      lotNumber: 'L1',
      quantity,
      unit,
    });
    lot.startInspection();
    lot.approve();
    return lots.create(lot);
  }

  describe('reserve', () => {
    it('reserva a quantidade e registra no histórico a carga, quem fez e o saldo que sobrou', async () => {
      const lot = await registerAvailableLot();

      const updated = await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
        actor: { id: operator.id },
      });

      expect(updated.reservedQuantity).toBe(40);
      expect(updated.availableQuantity).toBe(60);
      expect(lots.movements).toHaveLength(1);
      expect(lots.movements[0]).toMatchObject({
        lotId: lot.id,
        type: LotMovementType.RESERVED,
        quantity: 40,
        statusBefore: LotStatus.AVAILABLE,
        statusAfter: LotStatus.AVAILABLE,
        availableAfter: 60,
        shipmentId: 'shipment-1',
        shipmentCode: 'CARGO-1',
        actorId: operator.id,
        actorName: 'Maria Operadora',
        description: 'Reserva de 40 kg para a carga CARGO-1.',
      });
    });

    it('barra lote inexistente, de outro produto ou em outra unidade de medida', async () => {
      const lot = await registerAvailableLot();

      await expect(
        service.reserve({
          lotId: 'nope',
          shipment: shipmentRef(),
          quantity: 10,
        }),
      ).rejects.toThrow(ResourceNotFoundError);
      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef({ productId: 'product-002' }),
          quantity: 10,
        }),
      ).rejects.toThrow(/não pertence ao produto químico da carga/);
      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef({ unit: 't' }),
          quantity: 10,
        }),
      ).rejects.toThrow(/unidade de medida precisa ser a mesma/);
      expect(lots.movements).toHaveLength(0);
    });

    it('barra quantidade indisponível e lote fora de condições, sem gravar histórico', async () => {
      const lot = await registerAvailableLot();

      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef(),
          quantity: 100.5,
        }),
      ).rejects.toThrow(/Quantidade indisponível/);

      lot.quarantine();
      await lots.update(lot);

      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef(),
          quantity: 10,
        }),
      ).rejects.toThrow(BusinessRuleError);
      expect(lots.movements).toHaveLength(0);
    });

    it('rejeita quantidade com mais de 3 casas decimais', async () => {
      const lot = await registerAvailableLot();

      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef(),
          quantity: 1.2345,
        }),
      ).rejects.toThrow(/3 casas decimais/);
    });

    it('recusa a reserva se o saldo do lote mudou no meio da operação', async () => {
      const lot = await registerAvailableLot();
      lots.conflictsToSimulate = 1;

      await expect(
        service.reserve({
          lotId: lot.id,
          shipment: shipmentRef(),
          quantity: 10,
        }),
      ).rejects.toThrow(ConflictError);
      expect(lots.movements).toHaveLength(0);
    });
  });

  describe('returnReservation', () => {
    it('devolve tudo o que a carga tinha reservado e registra o motivo', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      const updated = await service.returnReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        reason: 'carga CARGO-1 cancelada',
      });

      expect(updated?.reservedQuantity).toBe(0);
      expect(updated?.availableQuantity).toBe(100);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.RETURNED,
        quantity: 40,
        availableAfter: 100,
        shipmentCode: 'CARGO-1',
        description: 'Devolução de 40 kg ao lote: carga CARGO-1 cancelada.',
      });
    });

    it('devolve só o que é da carga, sem tocar na reserva das outras', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef({ id: 'shipment-2', code: 'CARGO-2' }),
        quantity: 25,
      });

      const updated = await service.returnReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        reason: 'carga CARGO-1 cancelada',
      });

      expect(updated?.reservedQuantity).toBe(25);
      expect(updated?.availableQuantity).toBe(75);
    });

    it('funciona mesmo com o lote em quarentena, para a carga poder ser cancelada', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });
      const current = (await lots.findById(lot.id))!;
      current.quarantine();
      await lots.update(current);

      const updated = await service.returnReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        reason: 'carga CARGO-1 cancelada',
      });

      expect(updated?.status).toBe(LotStatus.QUARANTINED);
      expect(updated?.reservedQuantity).toBe(0);
    });

    it('não faz nada quando a carga já não tem reserva (devolvida ou já expedida)', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });
      await service.ship({ lotId: lot.id, shipment: shipmentRef() });
      const before = lots.movements.length;

      const result = await service.returnReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        reason: 'carga CARGO-1 removida',
      });

      expect(result).toBeNull();
      expect(lots.movements).toHaveLength(before);
    });
  });

  describe('ship', () => {
    it('registra a saída do que a carga tinha reservado', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      const updated = await service.ship({
        lotId: lot.id,
        shipment: shipmentRef(),
      });

      expect(updated.reservedQuantity).toBe(0);
      expect(updated.shippedQuantity).toBe(40);
      expect(updated.availableQuantity).toBe(60);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.SHIPPED,
        quantity: 40,
        availableAfter: 60,
        description: 'Saída de 40 kg na carga CARGO-1.',
      });
    });

    it('leva o lote a RELEASED quando a última carga sai com o que restava', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 100,
      });

      const updated = await service.ship({
        lotId: lot.id,
        shipment: shipmentRef(),
      });

      expect(updated.status).toBe(LotStatus.RELEASED);
      expect(lots.movements.at(-1)).toMatchObject({
        statusBefore: LotStatus.RESERVED,
        statusAfter: LotStatus.RELEASED,
        availableAfter: 0,
      });
    });

    it('barra a saída de lote em quarentena e de carga sem reserva', async () => {
      const lot = await registerAvailableLot();

      await expect(
        service.ship({ lotId: lot.id, shipment: shipmentRef() }),
      ).rejects.toThrow(/não tem quantidade reservada/);

      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });
      const current = (await lots.findById(lot.id))!;
      current.quarantine();
      await lots.update(current);

      await expect(
        service.ship({ lotId: lot.id, shipment: shipmentRef() }),
      ).rejects.toThrow(/QUARANTINED/);
      await expect(service.ensureUsable(lot.id, shipmentRef())).rejects.toThrow(
        BusinessRuleError,
      );
    });
  });

  describe('adjustReservation', () => {
    it('reserva a diferença quando a quantidade da carga aumenta', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      const updated = await service.adjustReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 55.5,
      });

      expect(updated.reservedQuantity).toBe(55.5);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.RESERVED,
        quantity: 15.5,
        availableAfter: 44.5,
      });
    });

    it('devolve o excedente quando a quantidade da carga diminui', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      const updated = await service.adjustReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 10,
      });

      expect(updated.reservedQuantity).toBe(10);
      expect(lots.movements.at(-1)).toMatchObject({
        type: LotMovementType.RETURNED,
        quantity: 30,
        availableAfter: 90,
      });
    });

    it('não registra nada quando a quantidade não mudou', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      await service.adjustReservation({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      expect(lots.movements).toHaveLength(1);
    });

    it('barra aumento acima do saldo e troca de unidade ou de produto da carga', async () => {
      const lot = await registerAvailableLot();
      await service.reserve({
        lotId: lot.id,
        shipment: shipmentRef(),
        quantity: 40,
      });

      await expect(
        service.adjustReservation({
          lotId: lot.id,
          shipment: shipmentRef(),
          quantity: 101,
        }),
      ).rejects.toThrow(/Quantidade indisponível/);
      await expect(
        service.adjustReservation({
          lotId: lot.id,
          shipment: shipmentRef({ unit: 'L' }),
          quantity: 40,
        }),
      ).rejects.toThrow(/unidade de medida/);
      await expect(
        service.adjustReservation({
          lotId: lot.id,
          shipment: shipmentRef({ productId: 'product-002' }),
          quantity: 40,
        }),
      ).rejects.toThrow(/não pertence ao produto/);
      expect((await lots.findById(lot.id))?.reservedQuantity).toBe(40);
    });
  });
});
