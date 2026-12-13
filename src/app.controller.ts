import { Controller, Get, Inject } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from '@/modules/user/infrastructure/auth/access-policy.decorator.js';

@Controller()
export class AppController {
  constructor(@Inject(AppService) private readonly appService: AppService) {}

  // Verificação de saúde: não devolve dados, então fica aberta como o login.
  @Get()
  @Public()
  getHello(): string {
    return this.appService.getHello();
  }
}
