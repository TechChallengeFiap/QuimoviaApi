import { ApiProperty } from '@nestjs/swagger';
import type { ShipmentStatusChange } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/status/list-shipment-status-history.use-case.js';
import { StatusShipment } from '@/modules/chemical-shipment/domain/value-objects/chemical-shipment/status-shipment.vo.js';

/** Uma mudança de status da carga. */
export class ShipmentStatusChangeResponseDto {
  @ApiProperty({
    type: String,
    enum: StatusShipment,
    enumName: 'StatusShipment',
    nullable: true,
    example: StatusShipment.REGISTERED,
    description: 'Status anterior; nulo no registro da carga',
  })
  from!: StatusShipment | null;

  @ApiProperty({
    type: String,
    enum: StatusShipment,
    enumName: 'StatusShipment',
    example: StatusShipment.ANALYZING,
    description: 'Status em que a carga ficou',
  })
  to!: StatusShipment;

  @ApiProperty({
    type: String,
    example: 'Maria Silva',
    description: 'Nome de quem fez a mudança, como era na época',
  })
  actorName!: string;

  @ApiProperty({
    type: Date,
    example: '2026-12-15T12:00:00.000Z',
    description: 'Quando a mudança aconteceu',
  })
  changedAt!: Date;

  static fromStatusChange(
    change: ShipmentStatusChange,
  ): ShipmentStatusChangeResponseDto {
    return {
      from: change.from,
      to: change.to,
      actorName: change.actorName,
      changedAt: change.changedAt,
    };
  }
}
