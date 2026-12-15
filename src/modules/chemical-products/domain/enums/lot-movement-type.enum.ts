/** Tipos de registro no histórico de um lote. */
export enum LotMovementType {
  /** Recebimento do lote no porto. */
  RECEIVED = 'RECEIVED',
  /** Mudança de status sem movimentação de quantidade (inspeção, quarentena, descarte...). */
  STATUS_CHANGED = 'STATUS_CHANGED',
  /** Quantidade reservada para uma carga registrada. */
  RESERVED = 'RESERVED',
  /** Quantidade devolvida ao saldo disponível (carga cancelada, removida ou reduzida). */
  RETURNED = 'RETURNED',
  /** Quantidade que saiu do porto em uma carga. */
  SHIPPED = 'SHIPPED',
}
