import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthConfig, authConfigFromEnv } from "./auth.config";
import { AUTH_CONFIG, TOKEN_VERIFIER } from "./auth.constants";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { TokenVerifier } from "./token-verifier";

// Guard global: todos los endpoints de la API exigen JWT (el Bull Board es
// un proceso aparte, interno/VPN, y el worker no expone HTTP).
@Module({
  providers: [
    { provide: AUTH_CONFIG, useFactory: authConfigFromEnv },
    {
      provide: TOKEN_VERIFIER,
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => (config.enabled ? new TokenVerifier(config) : null),
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AuthModule {}
