import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';
import { BusinessRuleError } from '@/shared/domain/errors/domain.error.js';

function createLot(quantity = 100, unit?: string): Lot {
  return Lot.create({
    chemicalProductId: 'product-001',
    lotNumber: 'L1',
    quantity,
    unit,
  });
}

/** Leva um lote recém-recebido até AVAILABLE pelo caminho normal. */
function createAvailableLot(quantity = 100, unit?: string): Lot {
  const lot = createLot(quantity, unit);
  lot.startInspection();
  lot.approve();
  return lot;
}

describe('Lot: saldo movimentado pelas cargas', () => {
  it('nasce com todo o saldo disponível, em kg quando a unidade não é informada', () => {
    const lot = createLot(1500.5);

    expect(lot.unit).toBe('kg');
    expect(lot.reservedQuantity).toBe(0);
    expect(lot.shippedQuantity).toBe(0);
    expect(lot.availableQuantity).toBe(1500.5);
    expect(createLot(10, ' t ').unit).toBe('t');
  });

  it('rejeita unidade vazia ou longa demais e só permite corrigi-la durante a conferência', () => {
    expect(() => createLot(10, '   ')).toThrow(BusinessRuleError);
    expect(() => createLot(10, 'x'.repeat(21))).toThrow(BusinessRuleError);

    const lot = createLot();
    lot.changeUnit('L');
    expect(lot.unit).toBe('L');

    lot.startInspection();
    lot.approve();
    expect(() => lot.changeUnit('kg')).toThrow(BusinessRuleError);
  });

  describe('reserva', () => {
    it('reserva parte do saldo e o lote continua AVAILABLE para outras cargas', () => {
      const lot = createAvailableLot();

      lot.reserveQuantity(40, 'CARGO-1');

      expect(lot.reservedQuantity).toBe(40);
      expect(lot.availableQuantity).toBe(60);
      expect(lot.status).toBe(LotStatus.AVAILABLE);
      expect(lot.reservedForOperationId).toBeNull();
    });

    it('quando uma única carga reserva tudo, o lote fica RESERVED e vinculado a ela', () => {
      const lot = createAvailableLot();

      lot.reserveQuantity(100, 'CARGO-1');

      expect(lot.availableQuantity).toBe(0);
      expect(lot.status).toBe(LotStatus.RESERVED);
      expect(lot.reservedForOperationId).toBe('CARGO-1');
    });

    it('quando várias cargas esgotam o saldo, o lote fica RESERVED sem vínculo com uma só', () => {
      const lot = createAvailableLot();

      lot.reserveQuantity(60, 'CARGO-1');
      lot.reserveQuantity(40, 'CARGO-2');

      expect(lot.status).toBe(LotStatus.RESERVED);
      expect(lot.reservedForOperationId).toBeNull();
    });

    it('barra quantidade maior que o saldo disponível, sem alterar o lote', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(70, 'CARGO-1');

      expect(() => lot.reserveQuantity(30.001, 'CARGO-2')).toThrow(
        /Quantidade indisponível/,
      );
      expect(lot.reservedQuantity).toBe(70);
      expect(lot.availableQuantity).toBe(30);
    });

    it('barra lotes que não estão AVAILABLE: em conferência, quarentena, vencido, armazenado ou esgotado', () => {
      const received = createLot();
      expect(() => received.reserveQuantity(1, 'CARGO-1')).toThrow(
        BusinessRuleError,
      );

      const quarantined = createAvailableLot();
      quarantined.quarantine();
      expect(() => quarantined.reserveQuantity(1, 'CARGO-1')).toThrow(
        /QUARANTINED/,
      );

      const expired = createAvailableLot();
      expired.expire();
      expect(() => expired.reserveQuantity(1, 'CARGO-1')).toThrow(/EXPIRED/);

      const stored = createAvailableLot();
      stored.store();
      expect(() => stored.reserveQuantity(1, 'CARGO-1')).toThrow(/IN_STORAGE/);

      const exhausted = createAvailableLot();
      exhausted.reserveQuantity(100, 'CARGO-1');
      expect(() => exhausted.reserveQuantity(1, 'CARGO-2')).toThrow(/RESERVED/);
    });

    it('rejeita quantidade zero, negativa ou não numérica', () => {
      const lot = createAvailableLot();

      expect(() => lot.reserveQuantity(0, 'CARGO-1')).toThrow(
        BusinessRuleError,
      );
      expect(() => lot.reserveQuantity(-5, 'CARGO-1')).toThrow(
        BusinessRuleError,
      );
      expect(() => lot.reserveQuantity(Number.NaN, 'CARGO-1')).toThrow(
        BusinessRuleError,
      );
    });

    it('não acumula resíduo de ponto flutuante nas quantidades', () => {
      const lot = createAvailableLot(0.3);

      lot.reserveQuantity(0.1, 'CARGO-1');
      lot.reserveQuantity(0.2, 'CARGO-2');

      expect(lot.reservedQuantity).toBe(0.3);
      expect(lot.availableQuantity).toBe(0);
      expect(lot.status).toBe(LotStatus.RESERVED);
    });
  });

  describe('devolução', () => {
    it('devolve a quantidade ao saldo disponível', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');

      lot.returnQuantity(40);

      expect(lot.reservedQuantity).toBe(0);
      expect(lot.availableQuantity).toBe(100);
      expect(lot.status).toBe(LotStatus.AVAILABLE);
    });

    it('um lote esgotado pelas cargas volta a AVAILABLE quando uma delas devolve', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(100, 'CARGO-1');

      lot.returnQuantity(100);

      expect(lot.status).toBe(LotStatus.AVAILABLE);
      expect(lot.reservedForOperationId).toBeNull();
      expect(lot.availableQuantity).toBe(100);
    });

    it('é aceita em qualquer status, sem tirar o lote da quarentena ou do vencimento', () => {
      const quarantined = createAvailableLot();
      quarantined.reserveQuantity(40, 'CARGO-1');
      quarantined.quarantine();

      quarantined.returnQuantity(40);

      expect(quarantined.status).toBe(LotStatus.QUARANTINED);
      expect(quarantined.reservedQuantity).toBe(0);

      const expired = createAvailableLot();
      expired.reserveQuantity(100, 'CARGO-1');
      expired.expire();

      expired.returnQuantity(100);

      expect(expired.status).toBe(LotStatus.EXPIRED);
      expect(expired.availableQuantity).toBe(100);
    });

    it('não devolve mais do que está reservado', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');

      expect(() => lot.returnQuantity(40.5)).toThrow(BusinessRuleError);
      expect(lot.reservedQuantity).toBe(40);
    });

    it('não mexe em uma reserva manual do lote', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');
      lot.reserve('OP-1');

      lot.returnQuantity(40);

      expect(lot.status).toBe(LotStatus.RESERVED);
      expect(lot.reservedForOperationId).toBe('OP-1');
    });
  });

  describe('saída', () => {
    it('move a quantidade de reservada para expedida', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');

      lot.shipQuantity(40);

      expect(lot.reservedQuantity).toBe(0);
      expect(lot.shippedQuantity).toBe(40);
      expect(lot.availableQuantity).toBe(60);
      expect(lot.status).toBe(LotStatus.AVAILABLE);
    });

    it('quando toda a quantidade recebida saiu, o lote chega a RELEASED', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(60, 'CARGO-1');
      lot.reserveQuantity(40, 'CARGO-2');

      lot.shipQuantity(60);
      expect(lot.status).toBe(LotStatus.RESERVED);

      lot.shipQuantity(40);

      expect(lot.status).toBe(LotStatus.RELEASED);
      expect(lot.shippedQuantity).toBe(100);
      expect(lot.availableQuantity).toBe(0);
      expect(lot.isTerminal()).toBe(true);
    });

    it('depois de uma saída parcial, a devolução do restante reabre o lote', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(60, 'CARGO-1');
      lot.reserveQuantity(40, 'CARGO-2');
      lot.shipQuantity(60);

      lot.returnQuantity(40);

      expect(lot.status).toBe(LotStatus.AVAILABLE);
      expect(lot.availableQuantity).toBe(40);
      expect(lot.shippedQuantity).toBe(60);
    });

    it('é barrada se o lote entrou em quarentena, venceu ou foi armazenado depois da reserva', () => {
      const quarantined = createAvailableLot();
      quarantined.reserveQuantity(40, 'CARGO-1');
      quarantined.quarantine();
      expect(() => quarantined.shipQuantity(40)).toThrow(/QUARANTINED/);
      expect(() => quarantined.ensureCanShip()).toThrow(BusinessRuleError);

      const expired = createAvailableLot();
      expired.reserveQuantity(40, 'CARGO-1');
      expired.expire();
      expect(() => expired.shipQuantity(40)).toThrow(/EXPIRED/);

      const stored = createAvailableLot();
      stored.reserveQuantity(40, 'CARGO-1');
      stored.store();
      expect(() => stored.shipQuantity(40)).toThrow(/IN_STORAGE/);
      expect(stored.reservedQuantity).toBe(40);
    });

    it('não expede mais do que está reservado', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');

      expect(() => lot.shipQuantity(41)).toThrow(BusinessRuleError);
      expect(lot.shippedQuantity).toBe(0);
    });
  });

  describe('convivência com as ações manuais do lote', () => {
    it('a quarentena mantém as reservas das cargas, e a liberação devolve o lote ao status certo', () => {
      const partial = createAvailableLot();
      partial.reserveQuantity(40, 'CARGO-1');
      partial.quarantine();
      expect(partial.reservedQuantity).toBe(40);

      partial.releaseFromQuarantine();
      expect(partial.status).toBe(LotStatus.AVAILABLE);

      const full = createAvailableLot();
      full.reserveQuantity(100, 'CARGO-1');
      full.quarantine();

      full.releaseFromQuarantine();

      expect(full.status).toBe(LotStatus.RESERVED);
      expect(full.availableQuantity).toBe(0);
    });

    it('a saída manual do lote inteiro não é permitida com quantidade reservada para cargas', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');

      expect(() => lot.release()).toThrow(/reservados para cargas/);
      expect(lot.status).toBe(LotStatus.AVAILABLE);
    });

    it('a saída manual registra como expedido tudo o que ainda estava no porto', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');
      lot.shipQuantity(40);

      lot.release();

      expect(lot.status).toBe(LotStatus.RELEASED);
      expect(lot.shippedQuantity).toBe(100);
      expect(lot.availableQuantity).toBe(0);
    });

    it('a reserva feita pelas cargas não pode ser cancelada manualmente', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(100, 'CARGO-1');

      expect(() => lot.cancelReservation()).toThrow(/reservado para cargas/);
      expect(lot.status).toBe(LotStatus.RESERVED);
    });

    it('um lote com quantidade reservada para cargas não pode ser descartado', () => {
      const lot = createAvailableLot();
      lot.reserveQuantity(40, 'CARGO-1');
      lot.expire();

      expect(() => lot.dispose()).toThrow(/cancele essas cargas/);

      lot.returnQuantity(40);
      lot.dispose();

      expect(lot.status).toBe(LotStatus.DISPOSED);
    });
  });

  describe('lotes anteriores ao controle de saldo', () => {
    const legacy = {
      id: 'lot-1',
      chemicalProductId: 'product-001',
      lotNumber: 'L1',
      quantity: 100,
      reservedForOperationId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('são reconstruídos em kg, com todo o saldo disponível', () => {
      const lot = Lot.restore({ ...legacy, status: LotStatus.AVAILABLE });

      expect(lot.unit).toBe('kg');
      expect(lot.availableQuantity).toBe(100);
    });

    it('um lote que já tinha saído por inteiro não tem saldo disponível', () => {
      const lot = Lot.restore({ ...legacy, status: LotStatus.RELEASED });

      expect(lot.shippedQuantity).toBe(100);
      expect(lot.availableQuantity).toBe(0);
    });
  });
});
