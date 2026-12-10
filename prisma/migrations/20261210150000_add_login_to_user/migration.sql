-- Login de acesso usado pelas rotas de operadores e despachantes da Fase 3.
-- Nulo para os usuários da Fase 2, que continuam autenticando por e-mail.
ALTER TABLE `User` ADD COLUMN `login` VARCHAR(60) NULL;

CREATE UNIQUE INDEX `User_login_key` ON `User`(`login`);
