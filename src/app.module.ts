import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from '@/shared/infrastructure/persistence/prisma/prisma.module.js';
import { DocumentComplianceModule } from '@/modules/document-compliance/document-compliance.module.js';
import { UserModule } from '@/modules/user/user.module.js';
import { ChemicalShipmentModule } from '@/modules/chemical-shipment/chemical-shipment.module.js';
import { InspectionModule } from '@/modules/inspection/inspection.module.js';
import { ChemicalProductsModule } from '@/modules/chemical-products/chemical-products.module.js';
import { AuthModule } from '@/modules/user/auth.module.js';
import { AuditLogModule } from '@/modules/audit-log/audit-log.module.js';
import { AuthGuard } from '@/modules/user/infrastructure/auth/auth.guard.js';
import { RolesGuard } from '@/modules/user/infrastructure/auth/roles.guard.js';

@Module({
  imports: [
    PrismaModule,
    UserModule,
    ChemicalShipmentModule,
    InspectionModule,
    DocumentComplianceModule,
    ChemicalProductsModule,
    AuthModule,
    AuditLogModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // #62: toda rota exige login (menos as marcadas com @Public()) e, por padrão,
    // só Operador ou Administrador alteram dados. A ordem importa: autenticar
    // antes de conferir o perfil. Ver docs/arquitetura/03-perfis-e-permissoes.md.
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
  ],
})
export class AppModule {}
