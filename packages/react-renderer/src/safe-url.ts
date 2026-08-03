const HREF_SCHEME_RE = /^(?:https?:|mailto:)/i;
const IMAGE_SOURCE_SCHEME_RE = /^https?:/i;
const URL_FORBIDDEN_CODE_POINT_RE = /[\u0000-\u001f\u007f\ufffd]/;

function safeUrl(value: string | undefined, allowedScheme: RegExp): string | undefined {
  return value !== undefined &&
    !URL_FORBIDDEN_CODE_POINT_RE.test(value) &&
    allowedScheme.test(value)
    ? value
    : undefined;
}

export function safeHref(href: string | undefined): string | undefined {
  return safeUrl(href, HREF_SCHEME_RE);
}

export function safeImageSrc(source: string | undefined): string | undefined {
  return safeUrl(source, IMAGE_SOURCE_SCHEME_RE);
}
