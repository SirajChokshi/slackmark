const ASCII_CONTROL_MAX_CODE_POINT = 0x1f;
const DELETE_CONTROL_CODE_POINT = 0x7f;
const C1_CONTROL_MIN_CODE_POINT = 0x80;
const C1_CONTROL_MAX_CODE_POINT = 0x9f;
const REPLACEMENT_CHARACTER_CODE_POINT = 0xfffd;
const HREF_SCHEME_RE = /^(?:https?:|mailto:)/i;
const IMAGE_SOURCE_SCHEME_RE = /^https?:/i;
const VISIBLE_LINK_TEXT_RE = /[^\p{C}\p{Z}\uFFFD]/u;

function hasForbiddenCodePoint(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const codePoint = value.charCodeAt(index);
    if (
      codePoint <= ASCII_CONTROL_MAX_CODE_POINT ||
      codePoint === DELETE_CONTROL_CODE_POINT ||
      (codePoint >= C1_CONTROL_MIN_CODE_POINT && codePoint <= C1_CONTROL_MAX_CODE_POINT) ||
      codePoint === REPLACEMENT_CHARACTER_CODE_POINT
    ) {
      return true;
    }
  }
  return false;
}

function safeUrl(value: string | undefined, allowedScheme: RegExp): string | undefined {
  return value !== undefined && !hasForbiddenCodePoint(value) && allowedScheme.test(value)
    ? value
    : undefined;
}

export function safeHref(href: string | undefined): string | undefined {
  return safeUrl(href, HREF_SCHEME_RE);
}

export function safeImageSrc(source: string | undefined): string | undefined {
  return safeUrl(source, IMAGE_SOURCE_SCHEME_RE);
}

export function visibleLinkText(label: string | undefined, href: string): string {
  if (label !== undefined && VISIBLE_LINK_TEXT_RE.test(label)) {
    return label;
  }
  return VISIBLE_LINK_TEXT_RE.test(href) ? href : "link";
}
