import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';

/**
 * O hash da senha nunca pode sair do domínio por descuido: `toObject()` é a
 * representação que alimenta respostas, e só `toPersistence()` carrega o hash.
 */
describe('exposição do hash da senha', () => {
  function createUser(): User {
    return User.create({
      name: 'Maria Silva',
      email: 'maria.silva@quimovia.com',
      login: 'maria.silva',
      passwordHash: 'hash:S3nhaForte!',
      role: UserRole.PORT_OPERATOR,
    });
  }

  it('não inclui o hash da senha em toObject()', () => {
    const properties = createUser().toObject();

    expect(properties).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(properties)).not.toContain('hash:');
  });

  it('inclui o hash da senha apenas em toPersistence()', () => {
    expect(createUser().toPersistence().passwordHash).toBe('hash:S3nhaForte!');
  });

  it('reconstrói o usuário a partir de toPersistence() sem perder dados', () => {
    const user = createUser();
    const restored = User.restore(user.toPersistence());

    expect(restored.toPersistence()).toEqual(user.toPersistence());
  });

  it('não expõe o hash ao serializar a entidade em JSON', () => {
    expect(JSON.stringify(createUser())).not.toContain('hash:');
  });
});
