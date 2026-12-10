import { forwardRef, Module } from '@nestjs/common';
import { DeleteAdministratorUseCase } from '@/modules/user/application/use-cases/administrators/delete-administrator.use-case.js';
import { ListAdministratorsUseCase } from '@/modules/user/application/use-cases/administrators/list-administrators.use-case.js';
import { UpdateAdministratorUseCase } from '@/modules/user/application/use-cases/administrators/update-administrator.use-case.js';
import { CreateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/create-dispatcher.use-case.js';
import { DeleteDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/delete-dispatcher.use-case.js';
import { ListDispatchersUseCase } from '@/modules/user/application/use-cases/dispatchers/list-dispatchers.use-case.js';
import { UpdateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/update-dispatcher.use-case.js';
import { CreateOperatorUseCase } from '@/modules/user/application/use-cases/operators/create-operator.use-case.js';
import { DeleteOperatorUseCase } from '@/modules/user/application/use-cases/operators/delete-operator.use-case.js';
import { ListOperatorsUseCase } from '@/modules/user/application/use-cases/operators/list-operators.use-case.js';
import { UpdateOperatorUseCase } from '@/modules/user/application/use-cases/operators/update-operator.use-case.js';
import { CreateUserUseCase } from '@/modules/user/application/use-cases/users/create-user.use-case.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import { FindUserByIdUseCase } from '@/modules/user/application/use-cases/users/find-user-by-id.use-case.js';
import { ListUsersUseCase } from '@/modules/user/application/use-cases/users/list-users.use-case.js';
import { UpdateUserUseCase } from '@/modules/user/application/use-cases/users/update-user.use-case.js';
import { ChangeUserRoleUseCase } from '@/modules/user/application/use-cases/users/change-user-role.use-case.js';
import { RegisterShipperUseCase } from '@/modules/user/application/use-cases/users/register-shipper.use-case.js';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import { ScryptPasswordHasher } from '@/modules/user/infrastructure/services/password-hasher.service.js';
import { PrismaSessionRepository } from '@/modules/user/infrastructure/persistence/prisma/prisma-session.repository.js';
import { PrismaUserRepository } from '@/modules/user/infrastructure/persistence/prisma/prisma-user.repository.js';
import { AuthModule } from '@/modules/user/auth.module.js';
import { AdministratorsController } from '@/modules/user/presentation/controllers/administrators.controller.js';
import { DispatchersController } from '@/modules/user/presentation/controllers/dispatchers.controller.js';
import { OperatorsController } from '@/modules/user/presentation/controllers/operators.controller.js';
import { UsersController } from '@/modules/user/presentation/controllers/users.controller.js';
import { USER_DIRECTORY } from '@/modules/user/public/user-directory.contract.js';
import { UserDirectoryService } from '@/modules/user/application/services/user-directory.service.js';

/**
 * Cadastro de usuários. Importa o AuthModule para proteger as rotas de
 * gestão com o AuthGuard e o RolesGuard; como o AuthModule também depende
 * deste módulo (repositórios e hash de senha), os dois se importam com
 * forwardRef.
 */
@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [
    UsersController,
    OperatorsController,
    AdministratorsController,
    DispatchersController,
  ],
  providers: [
    CreateUserUseCase,
    RegisterShipperUseCase,
    ListUsersUseCase,
    FindUserByIdUseCase,
    UpdateUserUseCase,
    ChangeUserRoleUseCase,
    DeleteUserUseCase,
    ListAdministratorsUseCase,
    UpdateAdministratorUseCase,
    DeleteAdministratorUseCase,
    CreateOperatorUseCase,
    ListOperatorsUseCase,
    UpdateOperatorUseCase,
    DeleteOperatorUseCase,
    CreateDispatcherUseCase,
    ListDispatchersUseCase,
    UpdateDispatcherUseCase,
    DeleteDispatcherUseCase,
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    { provide: USER_DIRECTORY, useClass: UserDirectoryService },
    { provide: SESSION_REPOSITORY, useClass: PrismaSessionRepository },
    { provide: PASSWORD_HASHER, useClass: ScryptPasswordHasher },
  ],
  exports: [
    USER_DIRECTORY,
    USER_REPOSITORY,
    SESSION_REPOSITORY,
    PASSWORD_HASHER,
  ],
})
export class UserModule {}
