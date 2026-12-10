import { randomUUID } from 'node:crypto';
import { BusinessRuleError } from '@/shared/domain/errors/domain.error.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';

const MIN_NAME_LENGTH = 3;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_LOGIN_LENGTH = 3;
const MAX_LOGIN_LENGTH = 60;
/** Letras, números, ponto, hífen e sublinhado; sem espaços nem acentos. */
const LOGIN_FORMAT = /^[a-z0-9._-]+$/;

export interface UserProperties {
  id: string;
  name: string;
  email: string;
  /** Login de acesso das rotas da Fase 3; nulo para quem só entra por e-mail. */
  login?: string | null;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** Data da exclusão lógica; ausente ou null para um usuário não excluído. */
  deletedAt?: Date | null;
}

/**
 * O usuário sem o hash da senha: é esta a forma que pode sair do domínio para
 * uma resposta da API. O hash só é exposto por `toPersistence()`, usado pelo
 * repositório, para que nenhuma serialização acidental da entidade o carregue.
 */
export type PublicUserProperties = Omit<UserProperties, 'passwordHash'>;

export interface CreateUserData {
  name: string;
  email: string;
  login?: string | null;
  passwordHash: string;
  role: UserRole;
  status?: UserStatus;
}

/** Dados com que um usuário excluído volta a ser cadastrado. */
export type ReregisterUserData = Omit<CreateUserData, 'email'>;

/**
 * Raiz do agregado Usuário.
 *
 * Concentra as invariantes do cadastro e do controle de acesso: nenhum atributo
 * é alterado sem passar por um de seus métodos. A unicidade do e-mail é a única
 * regra que a entidade não consegue garantir sozinha — ela depende do
 * repositório, que consulta o conjunto completo de usuários.
 *
 * A exclusão é lógica: o usuário excluído some das buscas e perde o acesso,
 * mas o registro continua no banco para o histórico das operações em que ele
 * aparece, e o e-mail continua reservado para ele.
 */
export class User {
  readonly id: string;
  readonly createdAt: Date;

  #name: string;
  #email: string;
  #login: string | null;
  #passwordHash: string;
  #role: UserRole;
  #status: UserStatus;
  #lastLoginAt: Date | null;
  #updatedAt: Date;
  #deletedAt: Date | null;

  private constructor(properties: UserProperties) {
    this.id = properties.id;
    this.createdAt = properties.createdAt;
    this.#name = properties.name;
    this.#email = properties.email;
    this.#login = properties.login ?? null;
    this.#passwordHash = properties.passwordHash;
    this.#role = properties.role;
    this.#status = properties.status;
    this.#lastLoginAt = properties.lastLoginAt;
    this.#updatedAt = properties.updatedAt;
    this.#deletedAt = properties.deletedAt ?? null;
  }

  /** Cria um novo usuário, validando os dados informados. */
  static create(data: CreateUserData): User {
    const now = new Date();

    return new User({
      id: randomUUID(),
      name: User.validateName(data.name),
      email: User.validateEmail(data.email),
      login: data.login == null ? null : User.validateLogin(data.login),
      passwordHash: User.validatePasswordHash(data.passwordHash),
      role: data.role,
      status: data.status ?? UserStatus.ACTIVE,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  /** Reconstrói um usuário já persistido, sem revalidar os dados. */
  static restore(properties: UserProperties): User {
    return new User(properties);
  }

  get name(): string {
    return this.#name;
  }

  get email(): string {
    return this.#email;
  }

  get login(): string | null {
    return this.#login;
  }

  get passwordHash(): string {
    return this.#passwordHash;
  }

  get role(): UserRole {
    return this.#role;
  }

  get status(): UserStatus {
    return this.#status;
  }

  get lastLoginAt(): Date | null {
    return this.#lastLoginAt;
  }

  get updatedAt(): Date {
    return this.#updatedAt;
  }

  get deletedAt(): Date | null {
    return this.#deletedAt;
  }

  get isDeleted(): boolean {
    return this.#deletedAt !== null;
  }

  rename(name: string): void {
    this.#name = User.validateName(name);
    this.markAsUpdated();
  }

  changeEmail(email: string): void {
    this.#email = User.validateEmail(email);
    this.markAsUpdated();
  }

  /** Define ou troca o login de acesso. */
  changeLogin(login: string): void {
    this.#login = User.validateLogin(login);
    this.markAsUpdated();
  }

  changePassword(passwordHash: string): void {
    this.#passwordHash = User.validatePasswordHash(passwordHash);
    this.markAsUpdated();
  }

  changeRole(role: UserRole): void {
    this.#role = role;
    this.markAsUpdated();
  }

  /**
   * Um usuário bloqueado não volta a ser ativo automaticamente: o desbloqueio
   * é uma decisão explícita do Administrador do Sistema.
   */
  activate(): void {
    if (this.#status === UserStatus.BLOCKED) {
      throw new BusinessRuleError(
        'Um usuário bloqueado não pode ser ativado diretamente; é necessário desbloqueá-lo.',
      );
    }

    this.changeStatus(UserStatus.ACTIVE);
  }

  deactivate(): void {
    this.changeStatus(UserStatus.INACTIVE);
  }

  block(): void {
    this.changeStatus(UserStatus.BLOCKED);
  }

  unblock(): void {
    if (this.#status !== UserStatus.BLOCKED) {
      throw new BusinessRuleError(
        'Apenas um usuário bloqueado pode ser desbloqueado.',
      );
    }

    this.changeStatus(UserStatus.ACTIVE);
  }

  /** Exclui o usuário logicamente, mantendo o registro. */
  delete(at: Date = new Date()): void {
    if (this.isDeleted) {
      throw new BusinessRuleError('O usuário já foi excluído.');
    }

    this.#deletedAt = at;
    this.markAsUpdated();
  }

  /**
   * Reativa o cadastro de um usuário excluído com os dados do novo cadastro,
   * mantendo o id, o e-mail e o histórico dele.
   */
  reregister(data: ReregisterUserData): void {
    if (!this.isDeleted) {
      throw new BusinessRuleError(
        'Apenas um usuário excluído pode ser cadastrado novamente.',
      );
    }

    this.#name = User.validateName(data.name);
    if (data.login != null) {
      this.#login = User.validateLogin(data.login);
    }
    this.#passwordHash = User.validatePasswordHash(data.passwordHash);
    this.#role = data.role;
    this.#status = data.status ?? UserStatus.ACTIVE;
    this.#deletedAt = null;
    this.markAsUpdated();
  }

  /**
   * Somente um usuário ativo e não excluído pode autenticar-se e abrir novas
   * sessões.
   */
  canAuthenticate(): boolean {
    return this.#status === UserStatus.ACTIVE && !this.isDeleted;
  }

  registerLogin(at: Date = new Date()): void {
    if (!this.canAuthenticate()) {
      throw new BusinessRuleError(
        `Usuário com status ${this.#status} não pode autenticar-se no sistema.`,
      );
    }

    this.#lastLoginAt = at;
    this.markAsUpdated();
  }

  /** Representação sem o hash da senha, segura para montar respostas. */
  toObject(): PublicUserProperties {
    return {
      id: this.id,
      name: this.#name,
      email: this.#email,
      login: this.#login,
      role: this.#role,
      status: this.#status,
      lastLoginAt: this.#lastLoginAt,
      createdAt: this.createdAt,
      updatedAt: this.#updatedAt,
      deletedAt: this.#deletedAt,
    };
  }

  /** Representação completa, com o hash, para gravação no banco. */
  toPersistence(): UserProperties {
    return { ...this.toObject(), passwordHash: this.#passwordHash };
  }

  private changeStatus(status: UserStatus): void {
    if (this.#status === status) {
      return;
    }

    this.#status = status;
    this.markAsUpdated();
  }

  private markAsUpdated(): void {
    this.#updatedAt = new Date();
  }

  private static validateName(name: string): string {
    const normalizedName = name.trim();

    if (normalizedName.length < MIN_NAME_LENGTH) {
      throw new BusinessRuleError(
        `O nome do usuário deve ter ao menos ${MIN_NAME_LENGTH} caracteres.`,
      );
    }

    return normalizedName;
  }

  private static validateEmail(email: string): string {
    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_FORMAT.test(normalizedEmail)) {
      throw new BusinessRuleError(`O e-mail "${email}" não é válido.`);
    }

    return normalizedEmail;
  }

  /**
   * O login é comparado sem diferenciar maiúsculas, por isso é guardado em
   * letras minúsculas.
   */
  private static validateLogin(login: string): string {
    const normalizedLogin = login.trim().toLowerCase();

    if (
      normalizedLogin.length < MIN_LOGIN_LENGTH ||
      normalizedLogin.length > MAX_LOGIN_LENGTH
    ) {
      throw new BusinessRuleError(
        `O login do usuário deve ter entre ${MIN_LOGIN_LENGTH} e ${MAX_LOGIN_LENGTH} caracteres.`,
      );
    }

    if (!LOGIN_FORMAT.test(normalizedLogin)) {
      throw new BusinessRuleError(
        `O login "${login}" não é válido: use apenas letras, números, ponto, hífen e sublinhado.`,
      );
    }

    return normalizedLogin;
  }

  private static validatePasswordHash(passwordHash: string): string {
    if (passwordHash.trim().length === 0) {
      throw new BusinessRuleError(
        'O hash da senha do usuário não pode ser vazio.',
      );
    }

    return passwordHash;
  }
}
