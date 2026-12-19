import { Lot } from '@/modules/chemical-products/domain/entities/lot.entity.js';
import { recordLotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import type { LotRepository } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { loadLotOfProduct } from './load-lot-of-product.js';
import { resolveLotActor, type LotActor } from './lot-actor.js';

/**
 * Aplica uma mudança de status em um lote do produto e grava, junto, o
 * registro no histórico do lote (quem fez, de qual status para qual).
 * As regras da transição continuam na entidade: `apply` só as aciona.
 */
export async function applyLotTransition(params: {
  lots: LotRepository;
  users?: UserRepository;
  chemicalProductId: string;
  lotId: string;
  /** O que aconteceu, em uma frase, para o histórico. */
  description: string;
  actor?: LotActor | null;
  apply: (lot: Lot) => void;
}): Promise<Lot> {
  const { lots, users, chemicalProductId, lotId, description, actor, apply } =
    params;
  const lot = await loadLotOfProduct(lots, chemicalProductId, lotId);
  const before = {
  status: lot.status,
  reservedQuantity: lot.reservedQuantity,
  shippedQuantity: lot.shippedQuantity,
  };

  apply(lot);

  const who = await resolveLotActor(users, actor);

  return lots.update(lot, {
    expectedState: before,
    movement: recordLotMovement(lot, {
      type: LotMovementType.STATUS_CHANGED,
      statusBefore: before.status,
      description,
      ...who,
    }),
  });
}
