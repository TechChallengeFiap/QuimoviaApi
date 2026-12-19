import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import type { UserPage } from '@/modules/user/domain/repositories/user.repository.js';

/**
 * Corpo de PUT /administradores/{id}.
 *
 * Os campos seguem a nomenclatura do edital da Fase 3, em português, como nas
 * demais rotas de perfis.
 */
export class UpdateAdministratorDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Novo nome do administrador',
    minLength: 3,
    example: 'Ana Souza',
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  nome?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'email',
    description: 'Novo e-mail do administrador',
    example: 'ana.souza@quimovia.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'password',
    description: 'Nova senha; quando omitida, a senha atual é mantida',
    minLength: 8,
    writeOnly: true,
    example: 'N0vaS3nhaForte!',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  senha?: string;
}

/** Parâmetros de GET /administradores. */
export class ListAdministratorsQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: 'Número da página desejada',
    minimum: 1,
    default: 1,
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina?: number;

  @ApiPropertyOptional({
    type: Number,
    description: 'Quantidade de administradores por página (máximo 100)',
    minimum: 1,
    maximum: 100,
    default: 20,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

/** Administrador do Sistema devolvido pelas rotas de `/administradores`. */
export class AdministratorResponseDto {
  @ApiProperty({
    type: String,
    description: 'Identificador do administrador',
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  })
  id: string;

  @ApiProperty({
    type: String,
    description: 'Nome completo do administrador',
    example: 'Ana Admin',
  })
  name: string;

  @ApiProperty({
    type: String,
    format: 'email',
    description: 'E-mail do administrador, sempre em letras minúsculas',
    example: 'ana.admin@quimovia.com',
  })
  email: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Login de acesso, sempre em letras minúsculas; nulo nos cadastros feitos antes da Fase 3',
    example: 'ana.admin',
  })
  login: string | null;

  @ApiProperty({
    enum: UserRole,
    enumName: 'UserRole',
    description: 'Perfil de acesso; sempre SYSTEM_ADMIN nesta rota',
    example: UserRole.SYSTEM_ADMIN,
  })
  role: UserRole;

  @ApiProperty({
    enum: UserStatus,
    enumName: 'UserStatus',
    description: 'Situação atual do administrador',
    example: UserStatus.ACTIVE,
  })
  status: UserStatus;

  @ApiProperty({
    type: Date,
    nullable: true,
    description:
      'Data e hora do último login; nulo enquanto o administrador não se autenticar',
    example: '2026-12-10T14:30:00.000Z',
  })
  lastLoginAt: Date | null;

  @ApiProperty({
    type: Date,
    description: 'Data e hora do cadastro',
    example: '2026-12-10T12:00:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    type: Date,
    description: 'Data e hora da última atualização',
    example: '2026-12-10T12:00:00.000Z',
  })
  updatedAt: Date;

  private constructor(data: AdministratorResponseDto) {
    Object.assign(this, data);
  }

  static fromEntity(user: User): AdministratorResponseDto {
    return new AdministratorResponseDto({
      id: user.id,
      name: user.name,
      email: user.email,
      login: user.login,
      role: user.role,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    });
  }
}

/** Página de administradores devolvida por GET /administradores. */
export class AdministratorPageResponseDto {
  @ApiProperty({
    type: () => [AdministratorResponseDto],
    description: 'Administradores da página, do cadastro mais recente ao mais antigo',
  })
  items: AdministratorResponseDto[];

  @ApiProperty({
    type: Number,
    description: 'Total de administradores cadastrados',
    example: 3,
  })
  total: number;

  @ApiProperty({
    type: Number,
    description: 'Página devolvida',
    example: 1,
  })
  pagina: number;

  @ApiProperty({
    type: Number,
    description: 'Quantidade de administradores por página',
    example: 20,
  })
  limite: number;

  private constructor(data: AdministratorPageResponseDto) {
    Object.assign(this, data);
  }

  static fromPage(page: UserPage): AdministratorPageResponseDto {
    return new AdministratorPageResponseDto({
      items: page.items.map((user) => AdministratorResponseDto.fromEntity(user)),
      total: page.total,
      pagina: page.page,
      limite: page.pageSize,
    });
  }
}
