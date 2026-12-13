import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, type JwtModuleOptions } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RedisService } from '../../common/services/redis.service';
import { AdminAccountController } from './controllers/admin-account.controller';
import { AdminActivityLogController } from './controllers/admin-activity-log.controller';
import { AdminRoleController } from './controllers/admin-role.controller';
import { AuthController } from './controllers/auth.controller';
import { EmailVerificationController } from './controllers/email-verification.controller';
import { Account } from './entities/account.entity';
import { AuthSession } from './entities/auth-session.entity';
import { Role } from './entities/role.entity';
import { UserActivityLog } from './entities/user-activity-log.entity';
import { AccountService } from './services/account.service';
import { ActivityLogService } from './services/activity-log.service';
import { AuthService } from './services/auth.service';
import { EmailVerificationService } from './services/email-verification.service';
import { RoleService } from './services/role.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Role, Account, AuthSession, UserActivityLog]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService): JwtModuleOptions => ({
        secret: configService.get<string>('jwt.secret'),
        signOptions: {
          expiresIn:
            configService.get<
              NonNullable<JwtModuleOptions['signOptions']>['expiresIn']
            >('jwt.expiresIn') || '15m',
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [
    AuthController,
    AdminAccountController,
    AdminActivityLogController,
    AdminRoleController,
    EmailVerificationController,
  ],
  providers: [
    AuthService,
    AccountService,
    ActivityLogService,
    RoleService,
    EmailVerificationService,
    RedisService,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    TypeOrmModule,
    AuthService,
    AccountService,
    ActivityLogService,
    RoleService,
    JwtModule,
    RedisService,
    EmailVerificationService,
  ],
})
export class IdentityModule {}
