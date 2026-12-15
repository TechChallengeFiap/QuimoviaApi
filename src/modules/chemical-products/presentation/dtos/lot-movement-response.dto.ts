import { ApiProperty } from '@nestjs/swagger';
import type { LotMovement } from '@/modules/chemical-products/domain/entities/lot-movement.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';

/** Um registro do histórico de um lote. */
export class LotMovementResponseDto {
  @ApiProperty({
    type: String,
    example: 'b0b7d4b4-6a4e-4a5f-9a53-0d2b3c1f7e11',
  })
  id: string;

  @ApiProperty({
    type: String,
    example: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  })
  lotId: string;

  @ApiProperty({
    enum: LotMovementType,
    enumName: 'LotMovementType',
    example: LotMovementType.RESERVED,
    description:
      'RECEIVED: recebimento do lote. STATUS_CHANGED: mudança de status. RESERVED: quantidade reservada por uma carga. RETURNED: quantidade devolvida ao saldo. SHIPPED: quantidade que saiu do porto em uma carga.',
  })
  type: LotMovementType;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 400,
    description: 'Quantidade movimentada. Nula nas mudanças de status.',
  })
  quantity: number | null;

  @ApiProperty({
    enum: LotStatus,
    enumName: 'LotStatus',
    nullable: true,
    example: LotStatus.AVAILABLE,
  })
  statusBefore: LotStatus | null;

  @ApiProperty({
    enum: LotStatus,
    enumName: 'LotStatus',
    example: LotStatus.AVAILABLE,
  })
  statusAfter: LotStatus;

  @ApiProperty({
    type: Number,
    example: 1100.5,
    description: 'Saldo disponível do lote logo depois do registro.',
  })
  availableAfter: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '0b6a8a5e-1c1f-4d0c-9a57-6a6a2a3b4c5d',
    description: 'Carga que originou a movimentação, quando houver.',
  })
  shipmentId: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'CARGO-2026-1A2B3C4D' })
  shipmentCode: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'c56a4180-65aa-42ec-a945-5fd21dec0538',
  })
  actorId: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Maria Operadora' })
  actorName: string | null;

  @ApiProperty({
    type: String,
    example: 'Reserva de 400 kg para a carga CARGO-2026-1A2B3C4D.',
  })
  description: string;

  @ApiProperty({ type: Date }) createdAt: Date;

  private constructor(data: LotMovementResponseDto) {
    Object.assign(this, data);
  }

  static fromMovement(movement: LotMovement): LotMovementResponseDto {
    return new LotMovementResponseDto({ ...movement });
  }
}
