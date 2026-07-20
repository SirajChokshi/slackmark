export function safeHref(href: string | undefined): string | undefined {
  return href !== undefined && /^(?:https?:|mailto:)/.test(href) ? href : undefined;
}
