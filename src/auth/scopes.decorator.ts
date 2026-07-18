import { SetMetadata } from "@nestjs/common";

export const SCOPES_KEY = "required_scopes";

// Scopes OAuth2 que exige el endpoint (claim `scope`, space-separated).
export const Scopes = (...scopes: string[]) => SetMetadata(SCOPES_KEY, scopes);
