import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { BusinessRuleError } from '@/shared/domain/errors/domain.error.js';

describe('User: login de acesso', () => {
  function create(login?: string | null): User {
    return User.create({
      name: 'Maria Silva',
      email: 'maria.silva@quimovia.com',
      login,
      passwordHash: 'hash:S3nhaForte!',
      role: UserRole.PORT_OPERATOR,
    });
  }

  it('fica nulo quando o login não é informado', () => {
    expect(create().login).toBeNull();
    expect(create(null).login).toBeNull();
  });

  it('guarda o login em letras minúsculas, sem espaços nas pontas', () => {
    expect(create('  Maria.Silva  ').login).toBe('maria.silva');
  });

  it.each(['abc', 'maria.silva', 'maria_silva', 'maria-silva', 'operador01'])(
    'aceita o login %p',
    (login) => {
      expect(create(login).login).toBe(login);
    },
  );

  it.each(['ab', 'maria silva', 'maria@silva', 'maríá', 'a'.repeat(61)])(
    'rejeita o login %p',
    (login) => {
      expect(() => create(login)).toThrow(BusinessRuleError);
    },
  );

  it('troca o login e marca a alteração', () => {
    const user = create('maria.silva');
    const updatedAt = user.updatedAt;

    user.changeLogin('Maria.Souza');

    expect(user.login).toBe('maria.souza');
    expect(user.updatedAt.getTime()).toBeGreaterThanOrEqual(
      updatedAt.getTime(),
    );
  });

  it('rejeita a troca por um login inválido', () => {
    const user = create('maria.silva');

    expect(() => user.changeLogin('maria silva')).toThrow(BusinessRuleError);
    expect(user.login).toBe('maria.silva');
  });

  it('expõe o login em toObject()', () => {
    expect(create('maria.silva').toObject().login).toBe('maria.silva');
  });

  it('mantém o login no recadastro quando ele não é informado', () => {
    const user = create('maria.silva');
    user.delete();

    user.reregister({
      name: 'Maria Silva',
      passwordHash: 'hash:N0vaS3nha!',
      role: UserRole.PORT_OPERATOR,
    });

    expect(user.login).toBe('maria.silva');
    expect(user.isDeleted).toBe(false);
  });
});
