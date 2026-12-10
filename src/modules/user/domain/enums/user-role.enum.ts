/**
 * Perfil/Cargo do usuário, que define o conjunto de ações permitidas a ele
 * dentro do sistema.
 */
export enum UserRole {
  PORT_OPERATOR = 'PORT_OPERATOR',
  SHIPPER_DRIVER = 'SHIPPER_DRIVER',
  TECHNICAL_MANAGER = 'TECHNICAL_MANAGER',
  OPERATIONS_MANAGER = 'OPERATIONS_MANAGER',
  SYSTEM_ADMIN = 'SYSTEM_ADMIN',
}

export const USER_ROLES = Object.values(UserRole);

/**
 * Perfis que respondem pelo "Operador" do edital da Fase 3.
 *
 * PORT_OPERATOR é o valor canônico, gravado em todo cadastro novo;
 * TECHNICAL_MANAGER e OPERATIONS_MANAGER são legado da Fase 2 e continuam
 * valendo como Operador nas permissões. Ver
 * docs/arquitetura/03-perfis-e-permissoes.md.
 */
export const OPERATOR_ROLES: readonly UserRole[] = [
  UserRole.PORT_OPERATOR,
  UserRole.TECHNICAL_MANAGER,
  UserRole.OPERATIONS_MANAGER,
];

/** Perfil canônico gravado em um cadastro novo de Operador. */
export const DEFAULT_OPERATOR_ROLE = UserRole.PORT_OPERATOR;

export function isOperatorRole(role: UserRole): boolean {
  return OPERATOR_ROLES.includes(role);
}
