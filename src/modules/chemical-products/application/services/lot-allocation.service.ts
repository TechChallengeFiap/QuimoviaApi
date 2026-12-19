import { Inject, Injectable, Optional } from '@nestjs/common';
import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import {
  recordLotMovement,
  reservedBalanceOf,
} from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type {
  LotBalanceSnapshot,
  LotRepository,
} from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import {
  BusinessRuleError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import {
  resolveLotActor,
  type LotActor,
} from '@/modules/chemical-products/application/use-cases/lots/lot-actor.js';

/** O que o lote precisa saber da carga que está movimentando o saldo. */
export interface ShipmentLotReference {
  id: string;
  code: string;
  productId: string;
  unit: string;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function snapshotOf(lot: Lot): LotBalanceSnapshot {
  return {
    status: lot.status,
    reservedQuantity: lot.reservedQuantity,
    shippedQuantity: lot.shippedQuantity,
  };
}

/**
 * Movimenta o saldo de um lote em nome de uma carga.
 *
 * É a porta de entrada do módulo de cargas para os lotes: a carga diz o que
 * aconteceu com ela (foi registrada, teve a quantidade alterada, foi
 * cancelada, entrou em movimentação) e este serviço aplica o efeito no lote e
 * grava o registro no histórico. As regras continuam na entidade Lot.
 *
 * Quanto a carga ainda tem reservado vem do próprio histórico do lote, e não
 * da quantidade atual da carga: assim a devolução e a saída sempre fecham com
 * o que foi de fato reservado.
 */
@Injectable()
export class LotAllocationService {
  constructor(
    @Inject(LOT_REPOSITORY) private readonly lots: LotRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly users?: UserRepository,
  ) {}

  /** Carga registrada: reserva a quantidade no lote. */
  async reserve(params: {
    lotId: string;
    shipment: ShipmentLotReference;
    quantity: number;
    actor?: LotActor | null;
  }): Promise<Lot> {
    const { lotId, shipment, actor } = params;
    const quantity = LotAllocationService.validateQuantity(params.quantity);
    const lot = await this.loadLotFor(lotId, shipment);
    const before = snapshotOf(lot);

    lot.reserveQuantity(quantity, shipment.code);

    return this.save(lot, before, actor, {
      type: LotMovementType.RESERVED,
      quantity,
      shipment,
      description: `Reserva de ${quantity} ${lot.unit} para a carga ${shipment.code}.`,
    });
  }

  /**
   * Quantidade (ou outro dado) da carga alterada: ajusta a reserva para o
   * novo total, reservando a diferença ou devolvendo o excedente.
   */
  async adjustReservation(params: {
    lotId: string;
    shipment: ShipmentLotReference;
    quantity: number;
    actor?: LotActor | null;
  }): Promise<Lot> {
    const { lotId, shipment, actor } = params;
    const target = LotAllocationService.validateQuantity(params.quantity);
    const lot = await this.loadLotFor(lotId, shipment);
    const reserved = await this.reservedBy(lot, shipment);
    const difference = round3(target - reserved);

    if (difference === 0) {
      return lot;
    }

    const before = snapshotOf(lot);

    if (difference > 0) {
      lot.reserveQuantity(difference, shipment.code);

      return this.save(lot, before, actor, {
        type: LotMovementType.RESERVED,
        quantity: difference,
        shipment,
        description: `Reserva de mais ${difference} ${lot.unit} para a carga ${shipment.code} (quantidade alterada para ${target} ${lot.unit}).`,
      });
    }

    const surplus = -difference;
    lot.returnQuantity(surplus);

    return this.save(lot, before, actor, {
      type: LotMovementType.RETURNED,
      quantity: surplus,
      shipment,
      description: `Devolução de ${surplus} ${lot.unit} da carga ${shipment.code} (quantidade alterada para ${target} ${lot.unit}).`,
    });
  }

  /**
   * Carga cancelada ou removida: devolve ao lote tudo o que ela ainda tinha
   * reservado. Não faz nada se a carga já não tem reserva (já foi cancelada
   * ou já saiu do porto).
   */
  async returnReservation(params: {
    lotId: string;
    shipment: ShipmentLotReference;
    /** Por que a quantidade voltou, para o histórico: "carga cancelada", "carga removida". */
    reason: string;
    actor?: LotActor | null;
  }): Promise<Lot | null> {
    const { lotId, shipment, reason, actor } = params;
    const lot = await this.lots.findById(lotId);

    if (!lot) {
      throw new ResourceNotFoundError('Lote', lotId);
    }

    const reserved = await this.reservedBy(lot, shipment);

    if (reserved <= 0) {
      return null;
    }

    const before = snapshotOf(lot);
    lot.returnQuantity(reserved);

    return this.save(lot, before, actor, {
      type: LotMovementType.RETURNED,
      quantity: reserved,
      shipment,
      description: `Devolução de ${reserved} ${lot.unit} ao lote: ${reason}.`,
    });
  }

  /** Carga em movimentação: registra a saída do porto de tudo o que ela tinha reservado. */
  async ship(params: {
    lotId: string;
    shipment: ShipmentLotReference;
    actor?: LotActor | null;
  }): Promise<Lot> {
    const { lotId, shipment, actor } = params;
    const lot = await this.loadLotFor(lotId, shipment);
    const reserved = await this.reservedBy(lot, shipment);

    if (reserved <= 0) {
      throw new BusinessRuleError(
        `A carga ${shipment.code} não tem quantidade reservada no lote "${lot.lotNumber}".`,
      );
    }

    const before = snapshotOf(lot);
    lot.shipQuantity(reserved);

    return this.save(lot, before, actor, {
      type: LotMovementType.SHIPPED,
      quantity: reserved,
      shipment,
      description: `Saída de ${reserved} ${lot.unit} na carga ${shipment.code}.`,
    });
  }

  /**
   * Carga prestes a ser liberada: o lote precisa continuar em condições de
   * uso. Um lote que entrou em quarentena, venceu ou foi armazenado depois da
   * reserva segura a carga.
   */
  async ensureUsable(
    lotId: string,
    shipment: ShipmentLotReference,
  ): Promise<void> {
    const lot = await this.loadLotFor(lotId, shipment);

    lot.ensureCanShip();
  }

  private async reservedBy(
    lot: Lot,
    shipment: ShipmentLotReference,
  ): Promise<number> {
    return reservedBalanceOf(
      await this.lots.listMovementsByShipment(lot.id, shipment.id),
    );
  }

  /** O lote precisa existir, ser do produto da carga e estar na mesma unidade de medida. */
  private async loadLotFor(
    lotId: string,
    shipment: ShipmentLotReference,
  ): Promise<Lot> {
    const lot = await this.lots.findById(lotId);

    if (!lot) {
      throw new ResourceNotFoundError('Lote', lotId);
    }

    if (lot.chemicalProductId !== shipment.productId) {
      throw new BusinessRuleError(
        `O lote "${lot.lotNumber}" não pertence ao produto químico da carga.`,
      );
    }

    if (lot.unit !== shipment.unit) {
      throw new BusinessRuleError(
        `A carga está em "${shipment.unit}" e o lote "${lot.lotNumber}" em "${lot.unit}": a unidade de medida precisa ser a mesma.`,
      );
    }

    return lot;
  }

  private async save(
    lot: Lot,
    before: LotBalanceSnapshot,
    actor: LotActor | null | undefined,
    movement: {
      type: LotMovementType;
      quantity: number;
      shipment: ShipmentLotReference;
      description: string;
    },
  ): Promise<Lot> {
    const who = await resolveLotActor(this.users, actor);

    return this.lots.update(lot, {
      expectedState: before,
      movement: recordLotMovement(lot, {
        type: movement.type,
        quantity: movement.quantity,
        statusBefore: before.status,
        shipmentId: movement.shipment.id,
        shipmentCode: movement.shipment.code,
        description: movement.description,
        ...who,
      }),
    });
  }

  private static validateQuantity(quantity: number): number {
    if (
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      throw new BusinessRuleError(
        'A quantidade da carga deve ser um número maior que zero.',
      );
    }

    if (round3(quantity) !== quantity) {
      throw new BusinessRuleError(
        'Uma carga vinculada a um lote aceita quantidade com no máximo 3 casas decimais.',
      );
    }

    return quantity;
  }
}
