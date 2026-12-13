import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import {
  AuthenticateByLoginUseCase,
  INVALID_LOGIN_CREDENTIALS_MESSAGE,
} from '@/modules/user/application/use-cases/auth/authenticate-by-login.use-case.js';
import { CreateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/create-dispatcher.use-case.js';
import { DeleteDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/delete-dispatcher.use-case.js';
import { ListDispatchersUseCase } from '@/modules/user/application/use-cases/dispatchers/list-dispatchers.use-case.js';
import { UpdateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/update-dispatcher.use-case.js';
import type { AuthenticatedSession } from '@/modules/user/application/use-cases/auth/validate-session.use-case.js';
import {
  DISPATCHER_MANAGER_ROLES,
  DISPATCHER_ROLES,
} from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import { AuthGuard } from '@/modules/user/infrastructure/auth/auth.guard.js';
import { Public } from '@/modules/user/infrastructure/auth/access-policy.decorator.js';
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
  CreateDispatcherDto,
  ListDispatchersQueryDto,
  DispatcherAuthenticationDto,
  DispatcherAuthenticationResponseDto,
  DispatcherPageResponseDto,
  DispatcherResponseDto,
  UpdateDispatcherDto,
} from '@/modules/user/presentation/dtos/dispatcher.dto.js';

const DISPATCHER_ID_EXAMPLE = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

const DISPATCHER_NOT_FOUND_EXAMPLE = {
  message: `Despachante não encontrado(a) para o identificador "${DISPATCHER_ID_EXAMPLE}".`,
  error: 'Not Found',
  statusCode: HttpStatus.NOT_FOUND,
};

const LOGIN_CONFLICT_EXAMPLE = {
  message: 'Já existe um usuário cadastrado com o login "maria.silva".',
  error: 'Conflict',
  statusCode: HttpStatus.CONFLICT,
};

const INSUFFICIENT_ROLE_EXAMPLE = {
  message: INSUFFICIENT_ROLE_MESSAGE,
  error: 'Forbidden',
  statusCode: HttpStatus.FORBIDDEN,
};

const INVALID_CREDENTIALS_EXAMPLE = {
  message: INVALID_LOGIN_CREDENTIALS_MESSAGE,
  error: 'Unauthorized',
  statusCode: HttpStatus.UNAUTHORIZED,
};

const ACCOUNT_WITHOUT_ACCESS_EXAMPLE = {
  message: `Usuário com status ${UserStatus.BLOCKED} não pode autenticar-se no sistema.`,
  error: 'Forbidden',
  statusCode: HttpStatus.FORBIDDEN,
};

const BUSINESS_RULE_EXAMPLE = {
  message: 'O nome do usuário deve ter ao menos 3 caracteres.',
  error: 'Unprocessable Entity',
  statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
};

/**
 * Rotas de despachantes exigidas pelo edital da Fase 3.
 *
 * O despachante é o perfil somente leitura. Cadastrá-lo, alterá-lo e excluí-lo
 * cabe ao Administrador do Sistema e aos Operadores; o perfil gravado é sempre
 * SHIPPER_DRIVER — ver docs/arquitetura/03-perfis-e-permissoes.md.
 */
@ApiTags('Despachantes')
@Controller('despachantes')
@UseFilters(DomainExceptionFilter)
export class DispatchersController {
  constructor(
    @Inject(CreateDispatcherUseCase)
    private readonly createDispatcherUseCase: CreateDispatcherUseCase,
    @Inject(ListDispatchersUseCase)
    private readonly listDispatchersUseCase: ListDispatchersUseCase,
    @Inject(UpdateDispatcherUseCase)
    private readonly updateDispatcherUseCase: UpdateDispatcherUseCase,
    @Inject(DeleteDispatcherUseCase)
    private readonly deleteDispatcherUseCase: DeleteDispatcherUseCase,
    @Inject(AuthenticateByLoginUseCase)
    private readonly authenticateByLoginUseCase: AuthenticateByLoginUseCase,
  ) {}

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...DISPATCHER_MANAGER_ROLES)
  @ApiOperation({
    summary: 'Cadastra um despachante',
    description:
      'Cria um despachante com a senha armazenada em hash e o perfil SHIPPER_DRIVER, somente leitura. O login e o e-mail são únicos no sistema, inclusive entre os cadastros excluídos. Cadastram despachantes o Administrador do Sistema e os Operadores.',
  })
  @ApiBody({
    type: CreateDispatcherDto,
    description: 'Dados do despachante.',
    examples: {
      padrao: {
        summary: 'Cadastro de despachante',
        description:
          'O despachante é criado ativo, com o perfil SHIPPER_DRIVER.',
        value: {
          nome: 'Maria Silva',
          email: 'maria.silva@quimovia.com',
          login: 'maria.silva',
          senha: 'S3nhaForte!',
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Despachante cadastrado com sucesso.',
    type: DispatcherResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Dados inválidos no corpo da requisição.',
    schema: {
      example: {
        message: [
          'nome must be longer than or equal to 3 characters',
          'email must be an email',
          'login deve conter apenas letras, números, ponto, hífen e sublinhado',
          'senha must be longer than or equal to 8 characters',
        ],
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
      },
    },
  })
  @ApiConflictResponse({
    description: 'O login ou o e-mail informado já pertence a outro usuário.',
    schema: { example: LOGIN_CONFLICT_EXAMPLE },
  })
  @ApiUnprocessableEntityResponse({
    description: 'Os dados violam uma regra de negócio do usuário.',
    schema: { example: BUSINESS_RULE_EXAMPLE },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Só o Administrador do Sistema e os Operadores podem cadastrar despachantes.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async createDispatcher(
    @Body(validationPipeFor(CreateDispatcherDto))
    createDispatcherDto: CreateDispatcherDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<DispatcherResponseDto> {
    const dispatcher = await this.createDispatcherUseCase.execute(
      {
        name: createDispatcherDto.nome,
        email: createDispatcherDto.email,
        login: createDispatcherDto.login,
        password: createDispatcherDto.senha,
      },
      { id: session.userId },
    );

    return DispatcherResponseDto.fromEntity(dispatcher);
  }

  @Get()
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'Lista os despachantes, com filtro por login',
    description:
      'Retorna uma lista paginada de despachantes, do cadastro mais recente para o mais antigo. Inclui os perfis que respondem por Despachante desde a Fase 2.',
  })
  @ApiQuery({
    name: 'login',
    required: false,
    type: String,
    description:
      'Filtra os despachantes cujo login contém o trecho informado, sem diferenciar maiúsculas',
    example: 'maria',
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
    description: 'Quantidade de despachantes por página (máximo 100)',
    example: 20,
  })
  @ApiOkResponse({
    description: 'Lista de despachantes retornada com sucesso.',
    type: DispatcherPageResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Filtro ou parâmetros de paginação inválidos.',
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
  async listDispatchers(
    @Query(validationPipeFor(ListDispatchersQueryDto))
    query: ListDispatchersQueryDto,
  ): Promise<DispatcherPageResponseDto> {
    const page = await this.listDispatchersUseCase.execute({
      login: query.login,
      page: query.pagina,
      pageSize: query.limite,
    });

    return DispatcherPageResponseDto.fromPage(page);
  }

  @Put(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...DISPATCHER_MANAGER_ROLES)
  @ApiOperation({
    summary: 'Atualiza um despachante',
    description:
      'Atualiza apenas os campos enviados. O login não é alterável, por ser a credencial de acesso. Um usuário que não é despachante responde 404 nesta rota.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do despachante',
    example: DISPATCHER_ID_EXAMPLE,
  })
  @ApiBody({
    type: UpdateDispatcherDto,
    description: 'Campos a serem atualizados; todos são opcionais.',
    examples: {
      alterarNome: {
        summary: 'Altera o nome',
        value: { nome: 'Maria Souza' },
      },
      alterarSenha: {
        summary: 'Altera a senha',
        value: { senha: 'N0vaS3nhaForte!' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Despachante atualizado com sucesso.',
    type: DispatcherResponseDto,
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
    description: 'Despachante não encontrado.',
    schema: { example: DISPATCHER_NOT_FOUND_EXAMPLE },
  })
  @ApiConflictResponse({
    description: 'O novo e-mail já pertence a outro usuário.',
    schema: {
      example: {
        message:
          'Já existe um usuário cadastrado com o e-mail "maria.silva@quimovia.com".',
        error: 'Conflict',
        statusCode: HttpStatus.CONFLICT,
      },
    },
  })
  @ApiUnprocessableEntityResponse({
    description: 'A alteração viola uma regra de negócio do usuário.',
    schema: { example: BUSINESS_RULE_EXAMPLE },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Só o Administrador do Sistema e os Operadores podem alterar um despachante.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async updateDispatcher(
    @Param('id') id: string,
    @Body(validationPipeFor(UpdateDispatcherDto))
    updateDispatcherDto: UpdateDispatcherDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<DispatcherResponseDto> {
    const dispatcher = await this.updateDispatcherUseCase.execute(
      id,
      {
        name: updateDispatcherDto.nome,
        email: updateDispatcherDto.email,
        password: updateDispatcherDto.senha,
      },
      { id: session.userId },
    );

    return DispatcherResponseDto.fromEntity(dispatcher);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...DISPATCHER_MANAGER_ROLES)
  @ApiOperation({
    summary: 'Exclui um despachante',
    description:
      'Exclusão lógica: o despachante deixa de aparecer na listagem e perde o acesso, com as sessões encerradas, mas o registro é mantido para o histórico. O login continua reservado.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do despachante',
    example: DISPATCHER_ID_EXAMPLE,
  })
  @ApiNoContentResponse({ description: 'Despachante excluído com sucesso.' })
  @ApiNotFoundResponse({
    description: 'Despachante não encontrado.',
    schema: { example: DISPATCHER_NOT_FOUND_EXAMPLE },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description:
      'Só o Administrador do Sistema e os Operadores podem excluir um despachante.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async deleteDispatcher(
    @Param('id') id: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<void> {
    await this.deleteDispatcherUseCase.execute(id, { id: session.userId });
  }

  @Post('autenticacao')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Autentica um despachante e inicia uma sessão',
    description:
      'Confere o login e a senha e, se a conta estiver ativa, devolve o token de acesso. O token vale até expiresAt ou até o logout em POST /auth/logout, e deve ser enviado nas demais rotas no cabeçalho Authorization: Bearer <token>.',
  })
  @ApiBody({
    type: DispatcherAuthenticationDto,
    description: 'Credenciais do despachante.',
    examples: {
      padrao: {
        summary: 'Autenticação com login e senha',
        description: 'O login é comparado sem diferenciar maiúsculas.',
        value: { login: 'maria.silva', senha: 'S3nhaForte!' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Despachante autenticado e sessão iniciada.',
    type: DispatcherAuthenticationResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Dados inválidos no corpo da requisição.',
    schema: {
      example: {
        message: ['login should not be empty', 'senha should not be empty'],
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
      },
    },
  })
  @ApiUnauthorizedResponse({
    description:
      'Login ou senha inválidos; a resposta não indica qual dos dois está errado, nem se o login pertence a outro perfil.',
    schema: { example: INVALID_CREDENTIALS_EXAMPLE },
  })
  @ApiForbiddenResponse({
    description: 'A conta está inativa ou bloqueada.',
    schema: { example: ACCOUNT_WITHOUT_ACCESS_EXAMPLE },
  })
  async authenticate(
    @Body(validationPipeFor(DispatcherAuthenticationDto))
    dispatcherAuthenticationDto: DispatcherAuthenticationDto,
  ): Promise<DispatcherAuthenticationResponseDto> {
    const result = await this.authenticateByLoginUseCase.execute({
      login: dispatcherAuthenticationDto.login,
      password: dispatcherAuthenticationDto.senha,
      allowedRoles: DISPATCHER_ROLES,
    });

    return DispatcherAuthenticationResponseDto.fromResult(result);
  }
}
