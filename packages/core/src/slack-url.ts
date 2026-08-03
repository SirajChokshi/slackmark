import { IMAGE_URL_MAX_CHARS } from "./constants.js";

const ABSOLUTE_HTTP_URL_RE = /^https?:\/\/[^/]/i;
const MAILTO_URL_RE = /^mailto:/i;
const WHITESPACE_CHARACTER_RE = /\s/u;

/**
 * Validate a URL for a Slack rich-text link.
 *
 * Slack requires an absolute HTTP(S) URL or a nonempty mailto target in
 * addition to excluding mrkdwn delimiters, whitespace, and control characters.
 */
export function isValidSlackLinkUrl(value: string): boolean {
  if (value.length === 0 || value.length > IMAGE_URL_MAX_CHARS || !hasSlackUrlCharacters(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return ABSOLUTE_HTTP_URL_RE.test(value) && url.origin !== "null";
    }
    return url.protocol === "mailto:" && MAILTO_URL_RE.test(value) && url.pathname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Validate an absolute HTTP(S) URL for image-bearing Block Kit fields.
 */
export function isValidSlackHttpUrl(
  value: string,
  maxChars: number = IMAGE_URL_MAX_CHARS,
): boolean {
  if (
    value.length === 0 ||
    value.length > maxChars ||
    !ABSOLUTE_HTTP_URL_RE.test(value) ||
    !hasSlackUrlCharacters(value)
  ) {
    return false;
  }
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.origin !== "null";
  } catch {
    return false;
  }
}

function hasSlackUrlCharacters(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      character === "|" ||
      character === "<" ||
      character === ">" ||
      WHITESPACE_CHARACTER_RE.test(character) ||
      codePoint <= 31 ||
      codePoint === 127
    ) {
      return false;
    }
  }
  return true;
}
