import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JWTPayload } from "jose";
import { AuthConfig } from "./auth.config";
import { AUTH_CONFIG, TOKEN_VERIFIER } from "./auth.constants";
import { SCOPES_KEY } from "./scopes.decorator";
import { TokenVerifier } from "./token-verifier";

interface AuthenticatedRequest {
  headers: Record<string, string | undefined>;
  auth?: JWTPayload;
}

// Orden de validación: firma+exp (JWKS) → iss/aud (los valida jose) → scopes.
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier | null,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config.enabled || !this.verifier) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (request.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) {
      throw new UnauthorizedException("bearer token requerido");
    }

    let payload: JWTPayload;
    try {
      payload = await this.verifier.verify(token);
    } catch {
      // Sin detalle del motivo hacia el cliente: no dar pistas del rechazo.
      throw new UnauthorizedException("token inválido");
    }

    const required =
      this.reflector.getAllAndOverride<string[]>(SCOPES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const granted = typeof payload.scope === "string" ? payload.scope.split(" ") : [];
    const missing = required.filter((scope) => !granted.includes(scope));
    if (missing.length > 0) {
      throw new ForbiddenException(`faltan scopes: ${missing.join(", ")}`);
    }

    request.auth = payload;
    return true;
  }
}
