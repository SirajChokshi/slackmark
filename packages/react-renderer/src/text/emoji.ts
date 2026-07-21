/**
 * Unicode fallbacks for the shortcode set emitted by packages/core.
 * Workspace resolvers and explicit Slack `unicode` values still take precedence.
 */
const CORE_EMOJI: Readonly<Record<string, string>> = {
  "+1": "👍",
  "-1": "👎",
  "100": "💯",
  blush: "😊",
  bug: "🐛",
  bulb: "💡",
  check: "✓",
  clap: "👏",
  eyes: "👀",
  fire: "🔥",
  gear: "⚙️",
  grinning: "😀",
  heart: "❤️",
  heavy_check_mark: "✔️",
  joy: "😂",
  link: "🔗",
  mag: "🔍",
  memo: "📝",
  ok_hand: "👌",
  pray: "🙏",
  rocket: "🚀",
  smile: "😄",
  sob: "😭",
  sparkles: "✨",
  star: "⭐",
  sweat_smile: "😅",
  tada: "🎉",
  thinking_face: "🤔",
  thumbsdown: "👎",
  thumbsup: "👍",
  warning: "⚠️",
  wave: "👋",
  white_check_mark: "✅",
  wink: "😉",
  x: "❌",
  zap: "⚡",
};

const UNICODE_SEQUENCE_RE = /^[0-9a-f]{1,6}(?:-[0-9a-f]{1,6})*$/i;

export function coreEmojiGlyph(name: string): string | undefined {
  return CORE_EMOJI[name];
}

export function unicodeEmoji(unicode: string | undefined): string | undefined {
  if (unicode === undefined || !UNICODE_SEQUENCE_RE.test(unicode)) {
    return undefined;
  }
  const codePoints = unicode.split("-").map((part) => Number.parseInt(part, 16));
  if (codePoints.some((point) => !Number.isFinite(point))) {
    return undefined;
  }
  try {
    return String.fromCodePoint(...codePoints);
  } catch {
    return undefined;
  }
}
