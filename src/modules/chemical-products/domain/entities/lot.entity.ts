import { randomUUID } from 'node:crypto';
import { BusinessRuleError } from '@/shared/domain/errors/domain.error.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';

const MAX_LOT_NUMBER_LENGTH = 60;
const LOT_NUMBER_FORMAT = /^[A-Z0-9][A-Z0-9._/-]*$/;
const MAX_OPERATION_ID_LENGTH = 120;
const MAX_UNIT_LENGTH = 20;
const DEFAULT_UNIT = 'kg';

/** Status a partir dos quais o lote não sai mais. */
const TERMINAL_STATUSES: ReadonlySet<LotStatus> = new Set([
  LotStatus.RELEASED,
  LotStatus.DISPOSED,
]);

/** Status em que os dados de recebimento (número, quantidade e unidade) ainda podem ser corrigidos. */
const EDITABLE_STATUSES: ReadonlySet<LotStatus> = new Set([
  LotStatus.RECEIVED,
  LotStatus.UNDER_INSPECTION,
]);

/** Status em que a quantidade reservada por uma carga pode sair do porto. */
const SHIPPABLE_STATUSES: ReadonlySet<LotStatus> = new Set([
  LotStatus.AVAILABLE,
  LotStatus.RESERVED,
]);

/** As quantidades têm 3 casas decimais no banco; o arredondamento evita resíduo de ponto flutuante. */
function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export interface LotProperties {
  id: string;
  chemicalProductId: string;
  lotNumber: string;
  /** Quantidade recebida. */
  quantity: number;
  /** Unidade de medida da quantidade (kg, t, L, m³...). */
  unit: string;
  /** Quantidade reservada para cargas que ainda não entraram em movimentação. */
  reservedQuantity: number;
  /** Quantidade que já saiu do porto. */
  shippedQuantity: number;
  status: LotStatus;
  /** Identificador da operação que reservou o lote, enquanto ele estiver RESERVED. */
  reservedForOperationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Na reconstrução, lotes anteriores ao controle de saldo não têm unidade nem quantidades movimentadas. */
export type RestoreLotProperties = Omit<
  LotProperties,
  'unit' | 'reservedQuantity' | 'shippedQuantity'
> &
  Partial<Pick<LotProperties, 'unit' | 'reservedQuantity' | 'shippedQuantity'>>;

export interface CreateLotData {
  chemicalProductId: string;
  lotNumber: string;
  quantity: number;
  unit?: string;
}

/**
 * Lote de um produto químico (raiz de agregado própria).
 *
 * Todo lote nasce RECEIVED e só muda de status pelos métodos de transição
 * abaixo, que concentram as regras de movimentação: apenas lotes AVAILABLE
 * podem ser movimentados livremente e lotes RESERVED só pela operação que os
 * reservou. A unicidade do número do lote por produto e a exigência de que o
 * produto esteja ativo são verificadas pelos casos de uso, via repositórios.
 *
 * Saldo: a quantidade recebida se divide em disponível, reservada (cargas
 * registradas que ainda não saíram) e expedida (cargas em movimentação).
 * As cargas movimentam o saldo por reserveQuantity, returnQuantity e
 * shipQuantity; quando todo o disponível é reservado o lote fica RESERVED, e
 * quando tudo é expedido ele fica RELEASED.
 */
export class Lot {
  readonly id: string;
  readonly chemicalProductId: string;
  readonly createdAt: Date;

  #lotNumber: string;
  #quantity: number;
  #unit: string;
  #reservedQuantity: number;
  #shippedQuantity: number;
  #status: LotStatus;
  #reservedForOperationId: string | null;
  #updatedAt: Date;

  private constructor(properties: LotProperties) {
    this.id = properties.id;
    this.chemicalProductId = properties.chemicalProductId;
    this.createdAt = properties.createdAt;
    this.#lotNumber = properties.lotNumber;
    this.#quantity = properties.quantity;
    this.#unit = properties.unit;
    this.#reservedQuantity = properties.reservedQuantity;
    this.#shippedQuantity = properties.shippedQuantity;
    this.#status = properties.status;
    this.#reservedForOperationId = properties.reservedForOperationId;
    this.#updatedAt = properties.updatedAt;
  }

  /** Registra o recebimento de um novo lote, validando os dados informados. */
  static create(data: CreateLotData): Lot {
    const now = new Date();

    return new Lot({
      id: randomUUID(),
      chemicalProductId: Lot.validateProductId(data.chemicalProductId),
      lotNumber: Lot.validateLotNumber(data.lotNumber),
      quantity: Lot.validateQuantity(data.quantity),
      unit: Lot.validateUnit(data.unit ?? DEFAULT_UNIT),
      reservedQuantity: 0,
      shippedQuantity: 0,
      status: LotStatus.RECEIVED,
      reservedForOperationId: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  /** Reconstrói um lote já persistido, sem revalidar os dados. */
  static restore(properties: RestoreLotProperties): Lot {
    return new Lot({
      ...properties,
      unit: properties.unit ?? DEFAULT_UNIT,
      reservedQuantity: properties.reservedQuantity ?? 0,
      // Um lote RELEASED anterior ao controle de saldo saiu por inteiro.
      shippedQuantity:
        properties.shippedQuantity ??
        (properties.status === LotStatus.RELEASED ? properties.quantity : 0),
    });
  }

  get lotNumber(): string {
    return this.#lotNumber;
  }

  get quantity(): number {
    return this.#quantity;
  }

  get unit(): string {
    return this.#unit;
  }

  get reservedQuantity(): number {
    return this.#reservedQuantity;
  }

  get shippedQuantity(): number {
    return this.#shippedQuantity;
  }

  /** Quantidade que ainda pode ser reservada por novas cargas. */
  get availableQuantity(): number {
    return round3(
      this.#quantity - this.#reservedQuantity - this.#shippedQuantity,
    );
  }

  get status(): LotStatus {
    return this.#status;
  }

  get reservedForOperationId(): string | null {
    return this.#reservedForOperationId;
  }

  get updatedAt(): Date {
    return this.#updatedAt;
  }

  /** Corrige o número do lote durante a conferência (RECEIVED ou UNDER_INSPECTION). */
  changeLotNumber(lotNumber: string): void {
    this.ensureEditable('alterar o número');
    this.#lotNumber = Lot.validateLotNumber(lotNumber);
    this.markAsUpdated();
  }

  /** Corrige a quantidade durante a conferência (RECEIVED ou UNDER_INSPECTION). */
  changeQuantity(quantity: number): void {
    this.ensureEditable('alterar a quantidade');
    this.#quantity = Lot.validateQuantity(quantity);
    this.markAsUpdated();
  }

  /** Corrige a unidade de medida durante a conferência (RECEIVED ou UNDER_INSPECTION). */
  changeUnit(unit: string): void {
    this.ensureEditable('alterar a unidade');
    this.#unit = Lot.validateUnit(unit);
    this.markAsUpdated();
  }

  /** RECEIVED -> UNDER_INSPECTION */
  startInspection(): void {
    this.transition(
      [LotStatus.RECEIVED],
      LotStatus.UNDER_INSPECTION,
      'iniciar a inspeção de',
    );
  }

  /** UNDER_INSPECTION -> AVAILABLE */
  approve(): void {
    this.transition(
      [LotStatus.UNDER_INSPECTION],
      LotStatus.AVAILABLE,
      'aprovar',
    );
    this.settleAvailability();
  }

  /** AVAILABLE -> RESERVED, vinculado à operação informada. */
  reserve(operationId: string): void {
    const validatedOperationId = Lot.validateOperationId(operationId);

    this.transition([LotStatus.AVAILABLE], LotStatus.RESERVED, 'reservar');
    this.#reservedForOperationId = validatedOperationId;
  }

  /** RESERVED -> AVAILABLE */
  cancelReservation(): void {
    if (this.#status === LotStatus.RESERVED && this.isFullyCommitted()) {
      throw new BusinessRuleError(
        'Todo o saldo do lote está reservado para cargas; a reserva só é desfeita quando uma carga é cancelada.',
      );
    }

    this.transition(
      [LotStatus.RESERVED],
      LotStatus.AVAILABLE,
      'cancelar a reserva de',
    );
    this.#reservedForOperationId = null;
  }

  /** AVAILABLE -> IN_STORAGE */
  store(): void {
    this.transition([LotStatus.AVAILABLE], LotStatus.IN_STORAGE, 'armazenar');
  }

  /** IN_STORAGE -> AVAILABLE */
  withdrawFromStorage(): void {
    this.transition(
      [LotStatus.IN_STORAGE],
      LotStatus.AVAILABLE,
      'retirar do armazenamento',
    );
    this.settleAvailability();
  }

  /** Qualquer status não final (exceto EXPIRED) -> QUARANTINED. Uma reserva ativa é desfeita. */
  quarantine(): void {
    this.transition(
      [
        LotStatus.RECEIVED,
        LotStatus.UNDER_INSPECTION,
        LotStatus.AVAILABLE,
        LotStatus.RESERVED,
        LotStatus.IN_STORAGE,
      ],
      LotStatus.QUARANTINED,
      'colocar em quarentena',
    );
    this.#reservedForOperationId = null;
  }

  /** QUARANTINED -> AVAILABLE */
  releaseFromQuarantine(): void {
    this.transition(
      [LotStatus.QUARANTINED],
      LotStatus.AVAILABLE,
      'liberar da quarentena',
    );
    this.settleAvailability();
  }

  /**
   * Saída definitiva do porto, pelo lote inteiro. Exige que o lote possa ser
   * movimentado pela operação informada: AVAILABLE sempre pode; RESERVED só
   * pela operação que o reservou. Não se aplica enquanto houver quantidade
   * reservada para cargas: nesse caso a saída acontece pelas próprias cargas.
   */
  release(operationId?: string): void {
    if (this.#reservedQuantity > 0) {
      throw new BusinessRuleError(
        `O lote tem ${this.#reservedQuantity} ${this.#unit} reservados para cargas em andamento; a saída acontece pela movimentação dessas cargas.`,
      );
    }

    this.ensureCanBeMovedBy(operationId);
    this.#shippedQuantity = this.#quantity;
    this.changeStatus(LotStatus.RELEASED);
    this.#reservedForOperationId = null;
  }

  /** Qualquer status não final -> EXPIRED. Uma reserva ativa é desfeita. */
  expire(): void {
    this.transition(
      [
        LotStatus.RECEIVED,
        LotStatus.UNDER_INSPECTION,
        LotStatus.AVAILABLE,
        LotStatus.RESERVED,
        LotStatus.IN_STORAGE,
        LotStatus.QUARANTINED,
      ],
      LotStatus.EXPIRED,
      'marcar como vencido',
    );
    this.#reservedForOperationId = null;
  }

  /** QUARANTINED ou EXPIRED -> DISPOSED. Exige que nenhuma carga ainda tenha quantidade reservada. */
  dispose(): void {
    const disposable = [LotStatus.QUARANTINED, LotStatus.EXPIRED];

    if (disposable.includes(this.#status) && this.#reservedQuantity > 0) {
      throw new BusinessRuleError(
        `O lote tem ${this.#reservedQuantity} ${this.#unit} reservados para cargas; cancele essas cargas antes de descartá-lo.`,
      );
    }

    this.transition(disposable, LotStatus.DISPOSED, 'descartar');
  }

  /**
   * Reserva parte do saldo para uma carga recém-registrada. Só lotes
   * AVAILABLE aceitam novas cargas, o que barra lotes vencidos, em quarentena,
   * armazenados ou ainda em conferência. Quando o saldo disponível zera, o
   * lote fica RESERVED; se toda a reserva é de uma única carga, ele fica
   * vinculado a ela.
   */
  reserveQuantity(quantity: number, operationId: string): void {
    const amount = Lot.validateMovementQuantity(quantity);
    const validatedOperationId = Lot.validateOperationId(operationId);

    if (this.#status !== LotStatus.AVAILABLE) {
      throw new BusinessRuleError(
        `O lote "${this.#lotNumber}" está ${this.#status} e não aceita novas cargas; apenas lotes AVAILABLE podem ser utilizados.`,
      );
    }

    if (amount > this.availableQuantity) {
      throw new BusinessRuleError(
        `Quantidade indisponível no lote "${this.#lotNumber}": solicitado ${amount} ${this.#unit}, disponível ${this.availableQuantity} ${this.#unit}.`,
      );
    }

    this.#reservedQuantity = round3(this.#reservedQuantity + amount);

    if (this.availableQuantity === 0) {
      this.#status = LotStatus.RESERVED;
      this.#reservedForOperationId =
        this.#reservedQuantity === amount ? validatedOperationId : null;
    }

    this.markAsUpdated();
  }

  /**
   * Devolve ao saldo disponível a quantidade reservada por uma carga cancelada
   * (ou reduzida). É aceita em qualquer status, para que uma carga sempre
   * possa ser cancelada; o lote só volta a AVAILABLE se estava RESERVED por
   * ter todo o saldo comprometido com cargas.
   */
  returnQuantity(quantity: number): void {
    const amount = Lot.validateMovementQuantity(quantity);

    if (amount > this.#reservedQuantity) {
      throw new BusinessRuleError(
        `Não é possível devolver ${amount} ${this.#unit} ao lote "${this.#lotNumber}": apenas ${this.#reservedQuantity} ${this.#unit} estão reservados.`,
      );
    }

    const wasFullyCommitted =
      this.#status === LotStatus.RESERVED && this.isFullyCommitted();

    this.#reservedQuantity = round3(this.#reservedQuantity - amount);

    if (wasFullyCommitted) {
      this.#status = LotStatus.AVAILABLE;
      this.#reservedForOperationId = null;
    }

    this.markAsUpdated();
  }

  /**
   * Registra a saída do porto da quantidade reservada por uma carga que
   * entrou em movimentação. Quando toda a quantidade recebida já saiu, o lote
   * chega ao status final RELEASED.
   */
  shipQuantity(quantity: number): void {
    const amount = Lot.validateMovementQuantity(quantity);

    this.ensureCanShip();

    if (amount > this.#reservedQuantity) {
      throw new BusinessRuleError(
        `Não é possível expedir ${amount} ${this.#unit} do lote "${this.#lotNumber}": apenas ${this.#reservedQuantity} ${this.#unit} estão reservados.`,
      );
    }

    this.#reservedQuantity = round3(this.#reservedQuantity - amount);
    this.#shippedQuantity = round3(this.#shippedQuantity + amount);

    if (this.#shippedQuantity >= this.#quantity) {
      this.#status = LotStatus.RELEASED;
      this.#reservedForOperationId = null;
    }

    this.markAsUpdated();
  }

  /**
   * A quantidade reservada só sai do porto se o lote continuar em condições
   * de uso: um lote que entrou em quarentena, venceu ou foi armazenado depois
   * da reserva segura as cargas que dependem dele.
   */
  ensureCanShip(): void {
    if (!SHIPPABLE_STATUSES.has(this.#status)) {
      throw new BusinessRuleError(
        `O lote "${this.#lotNumber}" está ${this.#status} e não pode ter quantidade liberada ou expedida.`,
      );
    }
  }

  /**
   * Regra central de movimentação: AVAILABLE pode ser movimentado por qualquer
   * operação; RESERVED apenas pela operação que o reservou; os demais, nunca.
   */
  canBeMovedBy(operationId?: string): boolean {
    if (this.#status === LotStatus.AVAILABLE) {
      return true;
    }

    if (this.#status === LotStatus.RESERVED) {
      return (
        operationId !== undefined &&
        operationId === this.#reservedForOperationId
      );
    }

    return false;
  }

  isTerminal(): boolean {
    return TERMINAL_STATUSES.has(this.#status);
  }

  toObject(): LotProperties {
    return {
      id: this.id,
      chemicalProductId: this.chemicalProductId,
      lotNumber: this.#lotNumber,
      quantity: this.#quantity,
      unit: this.#unit,
      reservedQuantity: this.#reservedQuantity,
      shippedQuantity: this.#shippedQuantity,
      status: this.#status,
      reservedForOperationId: this.#reservedForOperationId,
      createdAt: this.createdAt,
      updatedAt: this.#updatedAt,
    };
  }

  /** Todo o saldo que ainda está no porto já foi reservado por cargas. */
  private isFullyCommitted(): boolean {
    return this.#reservedQuantity > 0 && this.availableQuantity === 0;
  }

  /**
   * Um lote sem saldo disponível não pode aparecer como AVAILABLE: ao voltar
   * da quarentena ou do armazenamento com tudo reservado, ele fica RESERVED.
   */
  private settleAvailability(): void {
    if (this.#status === LotStatus.AVAILABLE && this.isFullyCommitted()) {
      this.#status = LotStatus.RESERVED;
      this.#reservedForOperationId = null;
    }
  }

  private transition(
    allowedFrom: LotStatus[],
    to: LotStatus,
    action: string,
  ): void {
    if (!allowedFrom.includes(this.#status)) {
      throw new BusinessRuleError(
        `Não é possível ${action} um lote com status ${this.#status}.`,
      );
    }

    this.changeStatus(to);
  }

  private ensureCanBeMovedBy(operationId?: string): void {
    if (this.canBeMovedBy(operationId)) {
      return;
    }

    if (this.#status === LotStatus.RESERVED) {
      throw new BusinessRuleError(
        `O lote está reservado para a operação "${this.#reservedForOperationId}" e só pode ser movimentado por ela.`,
      );
    }

    throw new BusinessRuleError(
      `Um lote com status ${this.#status} não pode ser movimentado.`,
    );
  }

  private ensureEditable(action: string): void {
    if (!EDITABLE_STATUSES.has(this.#status)) {
      throw new BusinessRuleError(
        `Não é possível ${action} de um lote com status ${this.#status}; isso só é permitido durante a conferência.`,
      );
    }
  }

  private changeStatus(status: LotStatus): void {
    this.#status = status;
    this.markAsUpdated();
  }

  private markAsUpdated(): void {
    this.#updatedAt = new Date();
  }

  private static validateProductId(productId: string): string {
    const normalizedId = productId?.trim() ?? '';

    if (normalizedId.length === 0) {
      throw new BusinessRuleError(
        'O lote deve pertencer a um produto químico.',
      );
    }

    return normalizedId;
  }

  private static validateLotNumber(lotNumber: string): string {
    const normalizedLotNumber = lotNumber?.trim().toUpperCase() ?? '';

    if (normalizedLotNumber.length === 0) {
      throw new BusinessRuleError('O número do lote não pode ser vazio.');
    }

    if (normalizedLotNumber.length > MAX_LOT_NUMBER_LENGTH) {
      throw new BusinessRuleError(
        `O número do lote deve ter no máximo ${MAX_LOT_NUMBER_LENGTH} caracteres.`,
      );
    }

    if (!LOT_NUMBER_FORMAT.test(normalizedLotNumber)) {
      throw new BusinessRuleError(
        `O número do lote "${lotNumber}" não é válido: use apenas letras, números, ponto, hífen, barra ou sublinhado.`,
      );
    }

    return normalizedLotNumber;
  }

  private static validateQuantity(quantity: number): number {
    if (
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      throw new BusinessRuleError(
        'A quantidade do lote deve ser um número maior que zero.',
      );
    }

    return quantity;
  }

  private static validateMovementQuantity(quantity: number): number {
    if (
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      throw new BusinessRuleError(
        'A quantidade movimentada deve ser um número maior que zero.',
      );
    }

    return round3(quantity);
  }

  private static validateUnit(unit: string): string {
    const normalizedUnit = unit?.trim() ?? '';

    if (normalizedUnit.length === 0) {
      throw new BusinessRuleError(
        'A unidade de medida do lote não pode ser vazia.',
      );
    }

    if (normalizedUnit.length > MAX_UNIT_LENGTH) {
      throw new BusinessRuleError(
        `A unidade de medida do lote deve ter no máximo ${MAX_UNIT_LENGTH} caracteres.`,
      );
    }

    return normalizedUnit;
  }

  private static validateOperationId(operationId: string): string {
    const normalizedId = operationId?.trim() ?? '';

    if (normalizedId.length === 0) {
      throw new BusinessRuleError(
        'A reserva de um lote exige a identificação da operação.',
      );
    }

    if (normalizedId.length > MAX_OPERATION_ID_LENGTH) {
      throw new BusinessRuleError(
        `A identificação da operação deve ter no máximo ${MAX_OPERATION_ID_LENGTH} caracteres.`,
      );
    }

    return normalizedId;
  }
}
