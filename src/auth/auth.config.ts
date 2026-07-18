export interface AuthConfig {
  enabled: boolean;
  jwksUrl: string;
  issuer: string;
  audience: string;
}

// Fail-closed: sin configuración completa la API no arranca. Deshabilitar
// auth exige decirlo explícitamente (AUTH_DISABLED=true, solo dev standalone).
export function authConfigFromEnv(): AuthConfig {
  const jwksUrl = process.env.AUTH_JWKS_URL ?? "";
  const issuer = process.env.AUTH_ISSUER ?? "";
  const audience = process.env.AUTH_AUDIENCE ?? "";

  if (process.env.AUTH_DISABLED === "true") {
    console.warn("⚠ auth deshabilitada (AUTH_DISABLED=true) — solo para dev standalone");
    return { enabled: false, jwksUrl, issuer, audience };
  }
  if (!jwksUrl || !issuer || !audience) {
    throw new Error(
      "auth mal configurada: faltan AUTH_JWKS_URL/AUTH_ISSUER/AUTH_AUDIENCE " +
        "(o declara AUTH_DISABLED=true explícitamente)",
    );
  }
  return { enabled: true, jwksUrl, issuer, audience };
}
