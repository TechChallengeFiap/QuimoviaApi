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
import { CreateOperatorUseCase } from '@/modules/user/application/use-cases/operators/create-operator.use-case.js';
import { DeleteOperatorUseCase } from '@/modules/user/application/use-cases/operators/delete-operator.use-case.js';
import { ListOperatorsUseCase } from '@/modules/user/application/use-cases/operators/list-operators.use-case.js';
import { UpdateOperatorUseCase } from '@/modules/user/application/use-cases/operators/update-operator.use-case.js';
import type { AuthenticatedSession } from '@/modules/user/application/use-cases/auth/validate-session.use-case.js';
import {
  OPERATOR_ROLES,
  UserRole,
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
  CreateOperatorDto,
  ListOperatorsQueryDto,
  OperatorAuthenticationDto,
  OperatorAuthenticationResponseDto,
  OperatorPageResponseDto,
  OperatorResponseDto,
  UpdateOperatorDto,
} from '@/modules/user/presentation/dtos/operator.dto.js';

const OPERATOR_ID_EXAMPLE = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

const OPERATOR_NOT_FOUND_EXAMPLE = {
  message: `Operador não encontrado(a) para o identificador "${OPERATOR_ID_EXAMPLE}".`,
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
 * Rotas de operadores exigidas pelo edital da Fase 3.
 *
 * O cadastro, a alteração e a exclusão são privativos do Administrador do
 * Sistema. O perfil gravado é sempre o canônico de Operador — ver
 * docs/arquitetura/03-perfis-e-permissoes.md.
 */
@ApiTags('Operadores')
@Controller('operadores')
@UseFilters(DomainExceptionFilter)
export class OperatorsController {
  constructor(
    @Inject(CreateOperatorUseCase)
    private readonly createOperatorUseCase: CreateOperatorUseCase,
    @Inject(ListOperatorsUseCase)
    private readonly listOperatorsUseCase: ListOperatorsUseCase,
    @Inject(UpdateOperatorUseCase)
    private readonly updateOperatorUseCase: UpdateOperatorUseCase,
    @Inject(DeleteOperatorUseCase)
    private readonly deleteOperatorUseCase: DeleteOperatorUseCase,
    @Inject(AuthenticateByLoginUseCase)
    private readonly authenticateByLoginUseCase: AuthenticateByLoginUseCase,
  ) {}

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  @ApiOperation({
    summary: 'Cadastra um operador',
    description:
      'Cria um operador com a senha armazenada em hash e o perfil PORT_OPERATOR. O login e o e-mail são únicos no sistema, inclusive entre os cadastros excluídos. Apenas o Administrador do Sistema pode cadastrar operadores.',
  })
  @ApiBody({
    type: CreateOperatorDto,
    description: 'Dados do operador.',
    examples: {
      padrao: {
        summary: 'Cadastro de operador',
        description: 'O operador é criado ativo, com o perfil PORT_OPERATOR.',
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
    description: 'Operador cadastrado com sucesso.',
    type: OperatorResponseDto,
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
    description: 'Apenas o Administrador do Sistema pode cadastrar operadores.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async createOperator(
    @Body(validationPipeFor(CreateOperatorDto))
    createOperatorDto: CreateOperatorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<OperatorResponseDto> {
    const operator = await this.createOperatorUseCase.execute(
      {
        name: createOperatorDto.nome,
        email: createOperatorDto.email,
        login: createOperatorDto.login,
        password: createOperatorDto.senha,
      },
      { id: session.userId },
    );

    return OperatorResponseDto.fromEntity(operator);
  }

  @Get()
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'Lista os operadores, com filtro por login',
    description:
      'Retorna uma lista paginada de operadores, do cadastro mais recente para o mais antigo. Inclui os perfis que respondem por Operador desde a Fase 2.',
  })
  @ApiQuery({
    name: 'login',
    required: false,
    type: String,
    description:
      'Filtra os operadores cujo login contém o trecho informado, sem diferenciar maiúsculas',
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
    description: 'Quantidade de operadores por página (máximo 100)',
    example: 20,
  })
  @ApiOkResponse({
    description: 'Lista de operadores retornada com sucesso.',
    type: OperatorPageResponseDto,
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
  async listOperators(
    @Query(validationPipeFor(ListOperatorsQueryDto))
    query: ListOperatorsQueryDto,
  ): Promise<OperatorPageResponseDto> {
    const page = await this.listOperatorsUseCase.execute({
      login: query.login,
      page: query.pagina,
      pageSize: query.limite,
    });

    return OperatorPageResponseDto.fromPage(page);
  }

  @Put(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  @ApiOperation({
    summary: 'Atualiza um operador',
    description:
      'Atualiza apenas os campos enviados. O login não é alterável, por ser a credencial de acesso. Um usuário que não é operador responde 404 nesta rota.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do operador',
    example: OPERATOR_ID_EXAMPLE,
  })
  @ApiBody({
    type: UpdateOperatorDto,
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
    description: 'Operador atualizado com sucesso.',
    type: OperatorResponseDto,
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
    description: 'Operador não encontrado.',
    schema: { example: OPERATOR_NOT_FOUND_EXAMPLE },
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
    description: 'Apenas o Administrador do Sistema pode alterar um operador.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async updateOperator(
    @Param('id') id: string,
    @Body(validationPipeFor(UpdateOperatorDto))
    updateOperatorDto: UpdateOperatorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<OperatorResponseDto> {
    const operator = await this.updateOperatorUseCase.execute(
      id,
      {
        name: updateOperatorDto.nome,
        email: updateOperatorDto.email,
        password: updateOperatorDto.senha,
      },
      { id: session.userId },
    );

    return OperatorResponseDto.fromEntity(operator);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  @ApiOperation({
    summary: 'Exclui um operador',
    description:
      'Exclusão lógica: o operador deixa de aparecer na listagem e perde o acesso, com as sessões encerradas, mas o registro é mantido para o histórico. O login continua reservado.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador do operador',
    example: OPERATOR_ID_EXAMPLE,
  })
  @ApiNoContentResponse({ description: 'Operador excluído com sucesso.' })
  @ApiNotFoundResponse({
    description: 'Operador não encontrado.',
    schema: { example: OPERATOR_NOT_FOUND_EXAMPLE },
  })
  @ApiRequiresAuthentication()
  @ApiForbiddenResponse({
    description: 'Apenas o Administrador do Sistema pode excluir um operador.',
    schema: { example: INSUFFICIENT_ROLE_EXAMPLE },
  })
  async deleteOperator(
    @Param('id') id: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<void> {
    await this.deleteOperatorUseCase.execute(id, { id: session.userId });
  }

  @Post('autenticacao')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Autentica um operador e inicia uma sessão',
    description:
      'Confere o login e a senha e, se a conta estiver ativa, devolve o token de acesso. O token vale até expiresAt ou até o logout em POST /auth/logout, e deve ser enviado nas demais rotas no cabeçalho Authorization: Bearer <token>.',
  })
  @ApiBody({
    type: OperatorAuthenticationDto,
    description: 'Credenciais do operador.',
    examples: {
      padrao: {
        summary: 'Autenticação com login e senha',
        description: 'O login é comparado sem diferenciar maiúsculas.',
        value: { login: 'maria.silva', senha: 'S3nhaForte!' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Operador autenticado e sessão iniciada.',
    type: OperatorAuthenticationResponseDto,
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
    @Body(validationPipeFor(OperatorAuthenticationDto))
    operatorAuthenticationDto: OperatorAuthenticationDto,
  ): Promise<OperatorAuthenticationResponseDto> {
    const result = await this.authenticateByLoginUseCase.execute({
      login: operatorAuthenticationDto.login,
      password: operatorAuthenticationDto.senha,
      allowedRoles: OPERATOR_ROLES,
    });

    return OperatorAuthenticationResponseDto.fromResult(result);
  }
}
