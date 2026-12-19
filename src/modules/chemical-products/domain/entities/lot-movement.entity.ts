import { randomUUID } from 'node:crypto';
import type { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import type { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';

const MAX_DESCRIPTION_LENGTH = 300;

/**
 * Registro imutável do histórico de um lote: o recebimento, cada mudança de
 * status e a quantidade que cada carga reservou, devolveu ou expediu. É por
 * ele que se responde "qual lote saiu em qual carga" e "o que voltou".
 */
export interface LotMovement {
  id: string;
  lotId: string;
  type: LotMovementType;
  /** Quantidade movimentada. Nula nas mudanças de status. */
  quantity: number | null;
  statusBefore: LotStatus | null;
  statusAfter: LotStatus;
  /** Saldo disponível do lote logo depois do registro. */
  availableAfter: number;
  /** Carga que originou a movimentação, quando houver. */
  shipmentId: string | null;
  shipmentCode: string | null;
  actorId: string | null;
  actorName: string | null;
  description: string;
  createdAt: Date;
}

export interface LotMovementData {
  type: LotMovementType;
  description: string;
  quantity?: number | null;
  statusBefore?: LotStatus | null;
  shipmentId?: string | null;
  shipmentCode?: string | null;
  actorId?: string | null;
  actorName?: string | null;
}

/** Monta o registro a partir do lote já alterado: o status e o saldo "depois" vêm dele. */
export function recordLotMovement(
  lot: Lot,
  data: LotMovementData,
): LotMovement {
  return {
    id: randomUUID(),
    lotId: lot.id,
    type: data.type,
    quantity: data.quantity ?? null,
    statusBefore: data.statusBefore ?? null,
    statusAfter: lot.status,
    availableAfter: lot.availableQuantity,
    shipmentId: data.shipmentId ?? null,
    shipmentCode: data.shipmentCode ?? null,
    actorId: data.actorId ?? null,
    actorName: data.actorName ?? null,
    description: data.description.slice(0, MAX_DESCRIPTION_LENGTH),
    createdAt: new Date(),
  };
}

/**
 * Quanto uma carga ainda tem reservado em um lote, a partir do que ela já
 * movimentou: o que reservou, menos o que devolveu e o que expediu.
 */
export function reservedBalanceOf(movements: readonly LotMovement[]): number {
  const balance = movements.reduce((total, movement) => {
    const quantity = movement.quantity ?? 0;

    if (movement.type === LotMovementType.RESERVED) {
      return total + quantity;
    }

    if (
      movement.type === LotMovementType.RETURNED ||
      movement.type === LotMovementType.SHIPPED
    ) {
      return total - quantity;
    }

    return total;
  }, 0);

  return Math.round(balance * 1000) / 1000;
}
