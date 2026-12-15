import { ApiProperty } from '@nestjs/swagger';
import type { LotMovementPage } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { LotMovementResponseDto } from './lot-movement-response.dto.js';

export class LotMovementPageResponseDto {
  @ApiProperty({ type: [LotMovementResponseDto] })
  items: LotMovementResponseDto[];

  @ApiProperty({ type: Number, example: 4 })
  total: number;

  @ApiProperty({ type: Number, example: 1 })
  page: number;

  @ApiProperty({ type: Number, example: 20 })
  pageSize: number;

  private constructor(data: LotMovementPageResponseDto) {
    Object.assign(this, data);
  }

  static fromPage(page: LotMovementPage): LotMovementPageResponseDto {
    return new LotMovementPageResponseDto({
      items: page.items.map((movement) =>
        LotMovementResponseDto.fromMovement(movement),
      ),
      total: page.total,
      page: page.page,
      pageSize: page.pageSize,
    });
  }
}
