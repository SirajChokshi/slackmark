import { isConfigurationError } from "../errors.js";
import { invalidRendererOptions } from "./renderer-options.js";

export function normalizeBaseUrl(baseUrl: string): string {
  if (typeof baseUrl !== "string" || baseUrl.length === 0 || baseUrl !== baseUrl.trim()) {
    throw invalidRendererOptions("baseUrl must be a nonempty trimmed string");
  }
  const normalized = baseUrl.replace(/\/+$/u, "");
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "https:" || parsed.username.length > 0 || parsed.password.length > 0) {
      throw invalidRendererOptions("baseUrl must be credential-free absolute HTTPS");
    }
  } catch (cause) {
    if (isConfigurationError(cause)) {
      throw cause;
    }
    throw invalidRendererOptions("baseUrl must be credential-free absolute HTTPS", cause);
  }
  return normalized;
}

export function normalizeFenceLanguage(lang: string): string {
  return lang.trim().toLowerCase();
}
