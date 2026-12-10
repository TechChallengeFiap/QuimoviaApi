import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Put,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { DeleteAdministratorUseCase } from '@/modules/user/application/use-cases/administrators/delete-administrator.use-case.js';
import { LAST_ADMINISTRATOR_MESSAGE } from '@/modules/user/application/use-cases/administrators/delete-administrator.use-case.js';
import { ListAdministratorsUseCase } from '@/modules/user/application/use-cases/administrators/list-administrators.use-case.js';
import { UpdateAdministratorUseCase } from '@/modules/user/application/use-cases/administrators/update-administrator.use-case.js';
import type { AuthenticatedSession } from '@/modules/user/application/use-cases/auth/validate-session.use-case.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { AuthGuard } from '@/modules/user/infrastructure/auth/auth.guard.js';
import { CurrentSession } from '@/modules/user/infrastructure/auth/current-session.decorator.js';
import { Roles } from '@/modules/user/infrastructure/auth/roles.decorator.js';
import {
  INSUFFICIENT_ROLE_MESSAGE,
  RolesGuard,
} from '@/modules/user/infrastructure/auth/roles.guard.js';
import { ApiRequiresAuthentication } from '@/shared/presentation/decorators/api-requires-authentication.decorator.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
import { validationPipeFor } from '@/shared/presentation/pipes/validation.pipe.js';
import {
  AdministratorPageResponseDto,
  AdministratorResponseDto,
  ListAdministratorsQueryDto,
  UpdateAdministratorDto,
} from '@/modules/user/presentation/dtos/administrator.dto.js';

const ADMINISTRATOR_ID_EXAMPLE = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

const ADMINISTRATOR_NOT_FOUND_EXAMPLE = {
  message: `Administrador não encontrado(a) para o identificador "${ADMINISTRATOR_ID_EXAMPLE}".`,
  error: 'Not Found',
  statusCode: HttpStatus.NOT_FOUND,
};

const INSUFFICIENT_ROLE_EXAMPLE = {
  message: INSUFFICIENT_ROLE_MESSAGE,
  error: 'Forbidden',
  statusCode: HttpStatus.FORBIDDEN,
};

const LAST_ADMINISTRATOR_EXAMPLE = {
  message: LAST_ADMINISTRATOR_MESSAGE,
  error: 'Unprocessable Entity',
  statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
};

/**
 * Rotas de administradores exigidas pelo edital da Fase 3.
 *
 * Não há rota de cadastro: o primeiro administrador vem do seed, e os demais
 * saem de PATCH /users/{id}/role. Todas as rotas aqui são privativas do
 * Administrador do Sistema — ver docs/arquitetura/03-perfis-e-permissoes.md.
 */
@ApiTags('Administradores')
@Controller('administradores')
@UseFilters(DomainExceptionFilter)
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.SYSTEM_ADMIN)
export class AdministratorsController {
  constructor(
    @Inject(ListAdministratorsUseCase)
    private readonly listAdministratorsUseCase: ListAdministratorsUseCase,
    @Inject(UpdateAdministratorUseCase)
    private readonly updateAdministratorUseCase: UpdateAdministratorUseCase,
    @Inject(DeleteAdministratorUseCase)
    private readonly deleteAdministratorUseCase: DeleteAdministratorUseCase,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lista os administradores',
    description:
      'Retorna uma lista paginada de Administradores do Sistema, do cadastro mais recente para o mais antigo.',
  })
  @ApiQuery({
    name: 'pagina',
    required: false,
    type: Number,
    minimum: 1,
    default: 1,
    description: 'Número da página desejada',
    example: 1,
  })
  @ApiQuery({
    name: 'limite',
    required: false,
    type: Number,
    minimum: 1,
    maximum: 100,
    default: 20,
    description: 'Quantidade de administradores por página (máximo 100)',
    example: 20,
  })
  @ApiOkResponse({
    description: 'Lista de administradores retornada com sucesso.',
    type: AdministratorPageResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Parâmetros de paginação inválidos.',
    schema: {
      example: {
        message: [
          'pagina must not be less than 1',
          'limite must not be greater than 100',
        ],
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
      },
    },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Apenas o Administrador do Sistema pode consultar os administradores.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async listAdministrators(
    @Query(validationPipeFor(ListAdministratorsQueryDto))
    query: ListAdministratorsQueryDto,
  ): Promise<AdministratorPageResponseDto> {
    const page = await this.listAdministratorsUseCase.execute({
      page: query.pagina,
      pageSize: query.limite,
    });

    return AdministratorPageResponseDto.fromPage(page);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Atualiza um administrador',
    description:
      'Atualiza apenas os campos enviados. O login não é alterável, por ser a credencial de acesso, e o perfil só muda por PATCH /users/{id}/role. Um usuário que não é administrador responde 404 nesta rota.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do administrador',
    example: ADMINISTRATOR_ID_EXAMPLE,
  })
  @ApiBody({
    type: UpdateAdministratorDto,
    description: 'Campos a serem atualizados; todos são opcionais.',
    examples: {
      alterarNome: {
        summary: 'Altera o nome',
        value: { nome: 'Ana Souza' },
      },
      alterarSenha: {
        summary: 'Altera a senha',
        value: { senha: 'N0vaS3nhaForte!' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Administrador atualizado com sucesso.',
    type: AdministratorResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Dados inválidos no corpo da requisição.',
    schema: {
      example: {
        message: ['email must be an email'],
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Administrador não encontrado.',
    schema: { example: ADMINISTRATOR_NOT_FOUND_EXAMPLE },
  })
  @ApiConflictResponse({
    description: 'O novo e-mail já pertence a outro usuário.',
    schema: {
      example: {
        message:
          'Já existe um usuário cadastrado com o e-mail "ana.souza@quimovia.com".',
        error: 'Conflict',
        statusCode: HttpStatus.CONFLICT,
      },
    },
  })
  @ApiUnprocessableEntityResponse({
    description: 'A alteração viola uma regra de negócio do usuário.',
    schema: {
      example: {
        message: 'O nome do usuário deve ter ao menos 3 caracteres.',
        error: 'Unprocessable Entity',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      },
    },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Apenas o Administrador do Sistema pode alterar um administrador.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async updateAdministrator(
    @Param('id') id: string,
    @Body(validationPipeFor(UpdateAdministratorDto))
    updateAdministratorDto: UpdateAdministratorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AdministratorResponseDto> {
    const administrator = await this.updateAdministratorUseCase.execute(
      id,
      {
        name: updateAdministratorDto.nome,
        email: updateAdministratorDto.email,
        password: updateAdministratorDto.senha,
      },
      { id: session.userId },
    );

    return AdministratorResponseDto.fromEntity(administrator);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Exclui um administrador',
    description:
      'Exclusão lógica: o administrador deixa de aparecer na listagem e perde o acesso, com as sessões encerradas, mas o registro é mantido para o histórico. O último administrador ativo não pode ser excluído.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do administrador',
    example: ADMINISTRATOR_ID_EXAMPLE,
  })
  @ApiNoContentResponse({ description: 'Administrador excluído com sucesso.' })
  @ApiNotFoundResponse({
    description: 'Administrador não encontrado.',
    schema: { example: ADMINISTRATOR_NOT_FOUND_EXAMPLE },
  })
  @ApiUnprocessableEntityResponse({
    description:
      'É o último Administrador do Sistema ativo; sem ele ninguém conseguiria cadastrar usuários.',
    schema: { example: LAST_ADMINISTRATOR_EXAMPLE },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Apenas o Administrador do Sistema pode excluir um administrador.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async deleteAdministrator(
    @Param('id') id: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<void> {
    await this.deleteAdministratorUseCase.execute(id, { id: session.userId });
  }
}
