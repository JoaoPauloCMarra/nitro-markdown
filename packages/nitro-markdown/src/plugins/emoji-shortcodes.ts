import type { MarkdownNode } from "../headless";
import type { MarkdownPlugin } from "../markdown";

/** The shortcodes that chat and commit messages use most. Pass more to `emojiShortcodes`. */
export const DEFAULT_EMOJI_SHORTCODES: Readonly<Record<string, string>> = {
  "+1": "👍",
  "-1": "👎",
  "100": "💯",
  arrow_down: "⬇️",
  arrow_left: "⬅️",
  arrow_right: "➡️",
  arrow_up: "⬆️",
  art: "🎨",
  bell: "🔔",
  blush: "😊",
  book: "📖",
  boom: "💥",
  bug: "🐛",
  bulb: "💡",
  calendar: "📅",
  cat: "🐱",
  chart_with_upwards_trend: "📈",
  checkered_flag: "🏁",
  clap: "👏",
  cloud: "☁️",
  coffee: "☕",
  computer: "💻",
  confused: "😕",
  construction: "🚧",
  cry: "😢",
  dog: "🐶",
  exclamation: "❗",
  eyes: "👀",
  fire: "🔥",
  gear: "⚙️",
  grinning: "😀",
  hammer: "🔨",
  heart: "❤️",
  heart_eyes: "😍",
  heavy_check_mark: "✔️",
  information_source: "ℹ️",
  iphone: "📱",
  joy: "😂",
  key: "🔑",
  laughing: "😆",
  link: "🔗",
  lock: "🔒",
  mag: "🔍",
  memo: "📝",
  moneybag: "💰",
  muscle: "💪",
  ok_hand: "👌",
  package: "📦",
  point_left: "👈",
  point_right: "👉",
  pray: "🙏",
  question: "❓",
  raised_hands: "🙌",
  recycle: "♻️",
  robot: "🤖",
  rocket: "🚀",
  rofl: "🤣",
  scream: "😱",
  skull: "💀",
  slightly_smiling_face: "🙂",
  smile: "😄",
  smiley: "😃",
  snowflake: "❄️",
  sob: "😭",
  sparkles: "✨",
  star: "⭐",
  sunglasses: "😎",
  sunny: "☀️",
  sweat_smile: "😅",
  tada: "🎉",
  thinking: "🤔",
  thumbsdown: "👎",
  thumbsup: "👍",
  trophy: "🏆",
  warning: "⚠️",
  wave: "👋",
  white_check_mark: "✅",
  wink: "😉",
  wrench: "🔧",
  x: "❌",
  zap: "⚡",
};

const SHORTCODE = /:([a-z0-9_+-]+):/g;
// Shortcodes in code, math and HTML are source, not text.
const SOURCE_TYPES: ReadonlySet<MarkdownNode["type"]> = new Set([
  "code_block",
  "code_inline",
  "math_block",
  "math_inline",
  "html_block",
  "html_inline",
]);

const replaceIn = (node: MarkdownNode, emoji: Readonly<Record<string, string>>): MarkdownNode => {
  if (SOURCE_TYPES.has(node.type)) return node;
  if (node.type === "text") {
    const content = node.content ?? "";
    if (!content.includes(":")) return node;
    const replaced = content.replace(SHORTCODE, (source, name: string) =>
      Object.prototype.hasOwnProperty.call(emoji, name) ? emoji[name]! : source,
    );
    return replaced === content ? node : { ...node, content: replaced };
  }
  if (!node.children) return node;
  let changed = false;
  const children = node.children.map((child) => {
    const next = replaceIn(child, emoji);
    if (next !== child) changed = true;
    return next;
  });
  // A node with no shortcode keeps its identity, so its view does not render again.
  return changed ? { ...node, children } : node;
};

/**
 * A plugin that draws `:shortcode:` as its emoji in text, such as `:rocket:`.
 * `extra` adds shortcodes or replaces defaults. A name that is not in the table stays as written.
 */
export const emojiShortcodes = (extra?: Readonly<Record<string, string>>): MarkdownPlugin => {
  const emoji = extra ? { ...DEFAULT_EMOJI_SHORTCODES, ...extra } : DEFAULT_EMOJI_SHORTCODES;
  return { name: "emoji-shortcodes", afterParse: (ast) => replaceIn(ast, emoji) };
};
