import { authConfigFromEnv } from "./auth.config";

describe("authConfigFromEnv", () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV };
    delete process.env.AUTH_DISABLED;
    delete process.env.AUTH_JWKS_URL;
    delete process.env.AUTH_ISSUER;
    delete process.env.AUTH_AUDIENCE;
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it("fail-closed: sin config completa la API no arranca", () => {
    process.env.AUTH_JWKS_URL = "http://auth/jwks"; // falta issuer y audience

    expect(() => authConfigFromEnv()).toThrow("auth mal configurada");
  });

  it("deshabilitar exige AUTH_DISABLED=true explícito", () => {
    process.env.AUTH_DISABLED = "true";

    expect(authConfigFromEnv().enabled).toBe(false);
  });

  it("con config completa queda habilitada", () => {
    process.env.AUTH_JWKS_URL = "http://cci-auth-service:3000/.well-known/jwks.json";
    process.env.AUTH_ISSUER = "https://auth.corecodeinnovation.com";
    process.env.AUTH_AUDIENCE = "taskforge";

    expect(authConfigFromEnv()).toEqual({
      enabled: true,
      jwksUrl: "http://cci-auth-service:3000/.well-known/jwks.json",
      issuer: "https://auth.corecodeinnovation.com",
      audience: "taskforge",
    });
  });
});
