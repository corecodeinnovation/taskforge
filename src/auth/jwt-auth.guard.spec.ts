import { ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthConfig } from "./auth.config";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { TokenVerifier } from "./token-verifier";

const config: AuthConfig = {
  enabled: true,
  jwksUrl: "http://auth/jwks",
  issuer: "https://auth.test",
  audience: "taskforge",
};

const contextFor = (
  headers: Record<string, string>,
  requiredScopes?: string[],
): { context: ExecutionContext; request: { headers: unknown; auth?: unknown } } => {
  const request = { headers };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
  jest
    .spyOn(Reflector.prototype, "getAllAndOverride")
    .mockReturnValue(requiredScopes as never);
  return { context, request };
};

describe("JwtAuthGuard", () => {
  let verifier: jest.Mocked<Pick<TokenVerifier, "verify">>;

  const guard = () =>
    new JwtAuthGuard(new Reflector(), config, verifier as unknown as TokenVerifier);

  beforeEach(() => {
    verifier = { verify: jest.fn() };
    jest.restoreAllMocks();
  });

  it("deja pasar todo cuando auth está deshabilitada", async () => {
    const { context } = contextFor({});
    const disabled = new JwtAuthGuard(new Reflector(), { ...config, enabled: false }, null);

    expect(await disabled.canActivate(context)).toBe(true);
  });

  it("rechaza 401 sin bearer token", async () => {
    const { context } = contextFor({});

    await expect(guard().canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it("rechaza 401 si la verificación falla (firma/exp/iss/aud)", async () => {
    verifier.verify.mockRejectedValue(new Error("expired"));
    const { context } = contextFor({ authorization: "Bearer malo" });

    await expect(guard().canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it("rechaza 403 si el token no trae el scope requerido", async () => {
    verifier.verify.mockResolvedValue({ scope: "taskforge:read" });
    const { context } = contextFor({ authorization: "Bearer ok" }, ["taskforge:enqueue"]);

    await expect(guard().canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it("acepta token válido con el scope y adjunta el payload al request", async () => {
    verifier.verify.mockResolvedValue({ sub: "gql-core", scope: "taskforge:enqueue" });
    const { context, request } = contextFor({ authorization: "Bearer ok" }, [
      "taskforge:enqueue",
    ]);

    expect(await guard().canActivate(context)).toBe(true);
    expect(request.auth).toMatchObject({ sub: "gql-core" });
  });

  it("acepta cuando el endpoint no exige scopes (solo autenticación)", async () => {
    verifier.verify.mockResolvedValue({ scope: "" });
    const { context } = contextFor({ authorization: "Bearer ok" }, undefined);

    expect(await guard().canActivate(context)).toBe(true);
  });
});
