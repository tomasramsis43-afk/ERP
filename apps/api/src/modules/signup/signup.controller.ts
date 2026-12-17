import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorators';
import { SignupDto } from './dto/signup.dto';
import { SignupService } from './signup.service';

@ApiTags('signup')
@Controller('signup')
export class SignupController {
  constructor(private readonly signup: SignupService) {}

  /** Public self-service signup of a new company on a 14-day trial. */
  @Public()
  @RateLimit('auth', 'signup', 'email')
  @Post()
  @HttpCode(201)
  create(@Body() dto: SignupDto, @Req() req: Request) {
    return this.signup.signup(dto, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }
}
