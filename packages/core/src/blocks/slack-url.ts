import { IMAGE_URL_MAX_CHARS } from "../constants.js";

const ABSOLUTE_HTTP_URL_RE = /^https?:\/\/[^/]/iu;
const WHITESPACE_CHARACTER_RE = /\s/u;

/**
 * Slack rich-text URLs accept absolute HTTP(S) and mailto destinations.
 * https://docs.slack.dev/reference/block-kit/block-elements/rich-text-elements
 */
export function isValidSlackLinkUrl(value: string): boolean {
  if (!hasValidSlackUrlCharacters(value, IMAGE_URL_MAX_CHARS)) {
    return false;
  }
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return ABSOLUTE_HTTP_URL_RE.test(value) && url.hostname.length > 0;
    }
    return url.protocol === "mailto:" && url.pathname.length > 0 && url.hostname.length === 0;
  } catch {
    return false;
  }
}

/**
 * Slack image URLs require an absolute HTTP(S) destination.
 * https://docs.slack.dev/reference/block-kit/blocks/image-block
 */
export function isValidSlackHttpUrl(value: string): boolean {
  if (!hasValidSlackUrlCharacters(value, IMAGE_URL_MAX_CHARS)) {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      ABSOLUTE_HTTP_URL_RE.test(value) &&
      url.hostname.length > 0
    );
  } catch {
    return false;
  }
}

function hasValidSlackUrlCharacters(value: string, maxChars: number): boolean {
  if (value.length === 0 || value.length > maxChars) {
    return false;
  }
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
