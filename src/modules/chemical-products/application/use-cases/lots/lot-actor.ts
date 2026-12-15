import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';

/** Quem executou a ação sobre o lote: o usuário logado, quando a rota o informa. */
export interface LotActor {
  id?: string | null;
  name?: string | null;
}

export interface ResolvedLotActor {
  actorId: string | null;
  actorName: string | null;
}

/** Completa o nome do usuário a partir do id, para o histórico do lote ficar legível. */
export async function resolveLotActor(
  users: UserRepository | undefined,
  actor?: LotActor | null,
): Promise<ResolvedLotActor> {
  const actorId = actor?.id ?? null;
  let actorName = actor?.name ?? null;

  if (!actorName && actorId && users) {
    const user = await users.findById(actorId);
    actorName = user?.name ?? null;
  }

  return { actorId, actorName };
}
