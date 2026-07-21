export function normalizeBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/u, "");
  if (normalized.length === 0) {
    throw new TypeError("baseUrl must not be empty");
  }
  return normalized;
}

export function normalizeFenceLanguage(lang: string): string {
  return lang.trim().toLowerCase();
}
