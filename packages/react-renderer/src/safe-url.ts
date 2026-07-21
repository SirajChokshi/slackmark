export function safeHref(href: string | undefined): string | undefined {
  return href !== undefined && /^(?:https?:|mailto:)/i.test(href) ? href : undefined;
}
