import { Controller, Get, Inject } from '@nestjs/common';
import { AppService } from './app.service.js';
import { ApiRequiresAuthentication } from '@/shared/presentation/decorators/api-requires-authentication.decorator.js';

@Controller()
export class AppController {
  constructor(@Inject(AppService) private readonly appService: AppService) {}

  // O edital exige login em toda rota que não seja de autenticação, inclusive esta.
  @Get()
  @ApiRequiresAuthentication()
  getHello(): string {
    return this.appService.getHello();
  }
}
