import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import type { UserPage } from '@/modules/user/domain/repositories/user.repository.js';
import type { LoginResult } from '@/modules/user/application/use-cases/auth/login.use-case.js';

const LOGIN_PATTERN = /^[a-zA-Z0-9._-]+$/;
const LOGIN_MESSAGE =
  'login deve conter apenas letras, números, ponto, hífen e sublinhado';

/**
 * Corpo de POST /despachantes.
 *
 * Os campos seguem a nomenclatura do edital da Fase 3, em português, como o
 * front já os envia.
 */
export class CreateDispatcherDto {
  @ApiProperty({
    type: String,
    description: 'Nome completo do despachante',
    minLength: 3,
    example: 'Maria Silva',
  })
  @IsString()
  @MinLength(3)
  nome!: string;

  @ApiProperty({
    type: String,
    format: 'email',
    description: 'E-mail do despachante; deve ser único no sistema',
    example: 'maria.silva@quimovia.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    type: String,
    description:
      'Login de acesso, único no sistema; é com ele que o despachante se autentica',
    minLength: 3,
    maxLength: 60,
    example: 'maria.silva',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(60)
  @Matches(LOGIN_PATTERN, { message: LOGIN_MESSAGE })
  login!: string;

  @ApiProperty({
    type: String,
    format: 'password',
    description: 'Senha de acesso; é armazenada apenas como hash',
    minLength: 8,
    writeOnly: true,
    example: 'S3nhaForte!',
  })
  @IsString()
  @MinLength(8)
  senha!: string;
}

/** Corpo de PUT /despachantes/{id}; todos os campos são opcionais. */
export class UpdateDispatcherDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Novo nome do despachante',
    minLength: 3,
    example: 'Maria Souza',
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  nome?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'email',
    description: 'Novo e-mail do despachante',
    example: 'maria.souza@quimovia.com',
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

/** Parâmetros de GET /despachantes. */
export class ListDispatchersQueryDto {
  @ApiPropertyOptional({
    type: String,
    description:
      'Filtra os despachantes cujo login contém o trecho informado, sem diferenciar maiúsculas',
    example: 'maria',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  login?: string;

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
    description: 'Quantidade de despachantes por página (máximo 100)',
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

/** Corpo de POST /despachantes/autenticacao. */
export class DispatcherAuthenticationDto {
  @ApiProperty({
    type: String,
    description: 'Login de acesso do despachante',
    example: 'maria.silva',
  })
  @IsString()
  @IsNotEmpty()
  login!: string;

  @ApiProperty({
    type: String,
    format: 'password',
    description: 'Senha de acesso do despachante',
    writeOnly: true,
    example: 'S3nhaForte!',
  })
  @IsString()
  @IsNotEmpty()
  senha!: string;
}

/**
 * Despachante exposto pela API.
 *
 * Como o UserResponseDto, não inclui o hash da senha. Diferente dele, inclui o
 * login, que é a credencial de acesso das rotas do edital.
 */
export class DispatcherResponseDto {
  @ApiProperty({
    type: String,
    description: 'Identificador do despachante',
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  })
  id: string;

  @ApiProperty({
    type: String,
    description: 'Nome completo do despachante',
    example: 'Maria Silva',
  })
  name: string;

  @ApiProperty({
    type: String,
    format: 'email',
    description: 'E-mail do despachante, sempre em letras minúsculas',
    example: 'maria.silva@quimovia.com',
  })
  email: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Login de acesso, sempre em letras minúsculas; nulo nos cadastros feitos antes da Fase 3',
    example: 'maria.silva',
  })
  login: string | null;

  @ApiProperty({
    enum: UserRole,
    enumName: 'UserRole',
    description: 'Perfil de acesso; sempre SHIPPER_DRIVER nesta rota',
    example: UserRole.SHIPPER_DRIVER,
  })
  role: UserRole;

  @ApiProperty({
    enum: UserStatus,
    enumName: 'UserStatus',
    description: 'Situação atual do despachante',
    example: UserStatus.ACTIVE,
  })
  status: UserStatus;

  @ApiProperty({
    type: Date,
    nullable: true,
    description:
      'Data e hora do último login; nulo enquanto o despachante não se autenticar',
    example: '2026-12-09T14:30:00.000Z',
  })
  lastLoginAt: Date | null;

  @ApiProperty({
    type: Date,
    description: 'Data e hora do cadastro',
    example: '2026-12-09T12:00:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    type: Date,
    description: 'Data e hora da última atualização',
    example: '2026-12-09T12:00:00.000Z',
  })
  updatedAt: Date;

  private constructor(data: DispatcherResponseDto) {
    Object.assign(this, data);
  }

  static fromEntity(user: User): DispatcherResponseDto {
    return new DispatcherResponseDto({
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

/** Página de despachantes devolvida por GET /despachantes. */
export class DispatcherPageResponseDto {
  @ApiProperty({
    type: [DispatcherResponseDto],
    description: 'Despachantes da página solicitada',
  })
  items: DispatcherResponseDto[];

  @ApiProperty({
    type: Number,
    description: 'Total de despachantes que atendem ao filtro informado',
    example: 42,
  })
  total: number;

  @ApiProperty({
    type: Number,
    description: 'Número da página retornada',
    example: 1,
  })
  pagina: number;

  @ApiProperty({
    type: Number,
    description: 'Quantidade máxima de despachantes por página',
    example: 20,
  })
  limite: number;

  private constructor(data: DispatcherPageResponseDto) {
    Object.assign(this, data);
  }

  static fromPage(page: UserPage): DispatcherPageResponseDto {
    return new DispatcherPageResponseDto({
      items: page.items.map((user) => DispatcherResponseDto.fromEntity(user)),
      total: page.total,
      pagina: page.page,
      limite: page.pageSize,
    });
  }
}

/**
 * Resposta de POST /despachantes/autenticacao.
 *
 * Mantém os mesmos nomes de campo do LoginResponseDto (accessToken, tokenType,
 * expiresAt, user) para que o front use um único tratamento de sessão nas duas
 * rotas de login.
 */
export class DispatcherAuthenticationResponseDto {
  @ApiProperty({
    type: String,
    description:
      'Token de acesso (JWT), enviado nas demais rotas no cabeçalho Authorization: Bearer <token>',
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIzZmE4NWY2NCIsInNpZCI6IjdjOWU2Njc5In0.c2lnbmF0dXJl',
  })
  accessToken: string;

  @ApiProperty({
    type: String,
    enum: ['Bearer'],
    description: 'Tipo do token, a ser usado no cabeçalho Authorization',
    example: 'Bearer',
  })
  tokenType: 'Bearer';

  @ApiProperty({
    type: Date,
    description: 'Data e hora em que a sessão e o token expiram',
    example: '2026-12-10T15:00:00.000Z',
  })
  expiresAt: Date;

  @ApiProperty({
    type: () => DispatcherResponseDto,
    description: 'Despachante autenticado',
  })
  user: DispatcherResponseDto;

  private constructor(data: DispatcherAuthenticationResponseDto) {
    Object.assign(this, data);
  }

  static fromResult(result: LoginResult): DispatcherAuthenticationResponseDto {
    return new DispatcherAuthenticationResponseDto({
      accessToken: result.accessToken,
      tokenType: 'Bearer',
      expiresAt: result.expiresAt,
      user: DispatcherResponseDto.fromEntity(result.user),
    });
  }
}
