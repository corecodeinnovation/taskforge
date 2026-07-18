import { JWTPayload, createRemoteJWKSet, jwtVerify } from "jose";
import { AuthConfig } from "./auth.config";

// Validación offline: el JWKS se cachea en memoria (jose lo refresca solo
// ante un kid desconocido), así que verificar no llama a auth-service por
// request y taskforge sigue operando aunque auth esté caído.
export class TokenVerifier {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly config: AuthConfig) {
    this.jwks = createRemoteJWKSet(new URL(config.jwksUrl));
  }

  async verify(token: string): Promise<JWTPayload> {
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.config.issuer,
      audience: this.config.audience,
      clockTolerance: 5,
    });
    return payload;
  }
}
