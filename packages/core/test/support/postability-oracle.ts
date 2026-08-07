const LIMITS = {
  blockId: 255,
  blocks: 50,
  charts: 2,
  containerChildren: 10,
  dataTableChars: 20_000,
  dataTableRows: 201,
  markdownChars: 12_000,
  messageText: 40_000,
  tableChars: 10_000,
  tableColumns: 20,
  tableRows: 100,
} as const;

const BLOCK_KEYS = {
  rich_text: ["type", "elements", "block_id"],
  header: ["type", "text", "level", "block_id"],
  divider: ["type", "block_id"],
  section: ["type", "text", "fields", "block_id"],
  image: ["type", "image_url", "slack_file", "alt_text", "title", "block_id"],
  context: ["type", "elements", "block_id"],
  markdown: ["type", "text", "block_id"],
  table: ["type", "rows", "column_settings", "block_id"],
  data_table: ["type", "caption", "rows", "page_size", "row_header_column_index", "block_id"],
  data_visualization: ["type", "title", "chart", "block_id"],
  container: [
    "type",
    "title",
    "rich_text_title",
    "subtitle",
    "child_blocks",
    "width",
    "is_collapsible",
    "default_collapsed",
    "has_header_divider",
    "block_id",
  ],
} as const;

const CONTAINER_CHILD_TYPES = new Set([
  "rich_text",
  "header",
  "divider",
  "section",
  "image",
  "context",
  "table",
]);
const HTTP_URL_RE = /^https?:\/\/[^/]/iu;
const WHITESPACE_RE = /\s/u;

type BlockType = keyof typeof BLOCK_KEYS;
type UnknownRecord = Readonly<Record<string, unknown>>;

interface Counters {
  dataTableChars: number;
  markdownChars: number;
  tableChars: number;
  charts: number;
}

/**
 * Independent outbound contract used only by tests.
 *
 * This intentionally imports no production schema, limits, URL helpers, or block types.
 */
export function assertOutboundPostable(blocks: unknown, text: unknown): void {
  assertText(text, "$.text", 1, LIMITS.messageText);
  assertFiniteNumbers(blocks);

  let wire: unknown;
  try {
    const json = JSON.stringify(blocks);
    wire = json === undefined ? undefined : (JSON.parse(json) as unknown);
  } catch {
    fail("$.blocks", "must survive a JSON round-trip");
  }

  const values = array(wire, "$.blocks");
  atMost(values.length, LIMITS.blocks, "$.blocks", "blocks");
  const counters: Counters = { dataTableChars: 0, markdownChars: 0, tableChars: 0, charts: 0 };
  values.forEach((block, index) =>
    assertBlock(block, `$.blocks[${String(index)}]`, counters, false),
  );
  atMost(counters.tableChars, LIMITS.tableChars, "$.blocks", "table characters");
  atMost(counters.dataTableChars, LIMITS.dataTableChars, "$.blocks", "data_table characters");
  atMost(counters.markdownChars, LIMITS.markdownChars, "$.blocks", "markdown characters");
  atMost(counters.charts, LIMITS.charts, "$.blocks", "charts");
}

function assertBlock(
  value: unknown,
  path: string,
  counters: Counters,
  containerChild: boolean,
): void {
  const block = record(value, path);
  const type = blockType(block["type"], `${path}.type`);
  keys(block, BLOCK_KEYS[type], path);
  if (block["block_id"] !== undefined) {
    assertText(block["block_id"], `${path}.block_id`, 1, LIMITS.blockId);
  }
  if (containerChild && !CONTAINER_CHILD_TYPES.has(type)) {
    fail(path, `"${type}" is not legal inside a container`);
  }

  switch (type) {
    case "rich_text":
      nonEmpty(block["elements"], `${path}.elements`);
      break;
    case "header":
      assertNestedText(block["text"], `${path}.text`);
      break;
    case "divider":
      break;
    case "section":
      if (block["text"] === undefined && block["fields"] === undefined) {
        fail(path, "requires text or fields");
      }
      if (block["text"] !== undefined) assertNestedText(block["text"], `${path}.text`);
      if (block["fields"] !== undefined) nonEmpty(block["fields"], `${path}.fields`);
      break;
    case "image":
      assertImage(block, path);
      break;
    case "context":
      nonEmpty(block["elements"], `${path}.elements`);
      break;
    case "markdown":
      counters.markdownChars += assertText(block["text"], `${path}.text`, 1).length;
      break;
    case "table":
      assertTable(block, path, counters, true);
      break;
    case "data_table":
      assertText(block["caption"], `${path}.caption`, 1);
      assertTable(block, path, counters, false);
      break;
    case "data_visualization":
      assertChart(block, path, counters);
      break;
    case "container": {
      const children = array(block["child_blocks"], `${path}.child_blocks`);
      atMost(children.length, LIMITS.containerChildren, `${path}.child_blocks`, "children");
      children.forEach((child, index) =>
        assertBlock(child, `${path}.child_blocks[${String(index)}]`, counters, true),
      );
      break;
    }
    default:
      assertNever(type);
  }
  scanUrls(block, path);
}

function assertImage(block: UnknownRecord, path: string): void {
  assertText(block["alt_text"], `${path}.alt_text`, 1);
  const hasUrl = block["image_url"] !== undefined;
  const hasFile = block["slack_file"] !== undefined;
  if (hasUrl === hasFile) fail(path, "requires exactly one image source");
  if (hasUrl) {
    httpUrl(block["image_url"], `${path}.image_url`);
    return;
  }
  const file = record(block["slack_file"], `${path}.slack_file`);
  keys(file, ["id", "url"], `${path}.slack_file`);
  if ((file["id"] === undefined) === (file["url"] === undefined)) {
    fail(`${path}.slack_file`, "requires exactly one source");
  }
  if (file["id"] !== undefined) assertText(file["id"], `${path}.slack_file.id`, 1, 255);
  if (file["url"] !== undefined) httpUrl(file["url"], `${path}.slack_file.url`);
}

function assertTable(
  block: UnknownRecord,
  path: string,
  counters: Counters,
  legacy: boolean,
): void {
  const rows = array(block["rows"], `${path}.rows`);
  const minRows = legacy ? 1 : 2;
  const maxRows = legacy ? LIMITS.tableRows : LIMITS.dataTableRows;
  if (rows.length < minRows || rows.length > maxRows) {
    fail(`${path}.rows`, `must contain ${String(minRows)}–${String(maxRows)} rows`);
  }

  let width: number | undefined;
  rows.forEach((rowValue, rowIndex) => {
    const rowPath = `${path}.rows[${String(rowIndex)}]`;
    const row = array(rowValue, rowPath);
    if (row.length === 0 || row.length > LIMITS.tableColumns) {
      fail(rowPath, "must contain 1–20 cells");
    }
    if (width === undefined) width = row.length;
    else if (row.length !== width) fail(rowPath, "must match the header width");
    row.forEach((cell, columnIndex) => {
      const chars = assertCell(
        cell,
        `${rowPath}[${String(columnIndex)}]`,
        legacy,
        !legacy && rowIndex === 0,
      );
      if (legacy) counters.tableChars += chars;
      else counters.dataTableChars += chars;
    });
  });

  if (legacy && block["column_settings"] !== undefined) {
    const settings = array(block["column_settings"], `${path}.column_settings`);
    atMost(settings.length, LIMITS.tableColumns, `${path}.column_settings`, "settings");
    settings.forEach((setting, index) => {
      const settingPath = `${path}.column_settings[${String(index)}]`;
      keys(record(setting, settingPath), ["align", "is_wrapped"], settingPath);
    });
  }
}

function assertCell(value: unknown, path: string, legacy: boolean, dataHeader: boolean): number {
  const cell = record(value, path);
  switch (cell["type"]) {
    case "raw_text":
      keys(cell, ["type", "text"], path);
      return assertText(cell["text"], `${path}.text`, 1).length;
    case "raw_number":
      keys(cell, ["type", "value", "text"], path);
      if (legacy) fail(path, "legacy table output cannot contain raw_number");
      finite(cell["value"], `${path}.value`);
      return assertText(cell["text"], `${path}.text`, 1).length;
    case "rich_text":
      if (dataHeader) fail(path, "data_table header cannot contain rich_text");
      nonEmpty(cell["elements"], `${path}.elements`);
      return JSON.stringify(cell).length;
    default:
      return fail(`${path}.type`, "unsupported table cell");
  }
}

function assertChart(block: UnknownRecord, path: string, counters: Counters): void {
  counters.charts += 1;
  assertText(block["title"], `${path}.title`, 1, 50);
  const chart = record(block["chart"], `${path}.chart`);
  switch (chart["type"]) {
    case "pie":
      array(chart["segments"], `${path}.chart.segments`).forEach((segment, index) => {
        const value = record(segment, `${path}.chart.segments[${String(index)}]`);
        if (finite(value["value"], `${path}.chart.segments[${String(index)}].value`) <= 0) {
          fail(`${path}.chart.segments[${String(index)}].value`, "must be positive");
        }
      });
      break;
    case "bar":
    case "area":
    case "line":
      array(chart["series"], `${path}.chart.series`).forEach((series, seriesIndex) => {
        const oneSeries = record(series, `${path}.chart.series[${String(seriesIndex)}]`);
        array(oneSeries["data"], `${path}.chart.series[${String(seriesIndex)}].data`).forEach(
          (point, pointIndex) =>
            finite(
              record(
                point,
                `${path}.chart.series[${String(seriesIndex)}].data[${String(pointIndex)}]`,
              )["value"],
              `${path}.chart.series[${String(seriesIndex)}].data[${String(pointIndex)}].value`,
            ),
        );
      });
      break;
    default:
      fail(`${path}.chart.type`, "unsupported chart type");
  }
}

function scanUrls(value: unknown, path: string): void {
  walk(value, path, (item, itemPath) => {
    if (item["type"] === "link") linkUrl(item["url"], `${itemPath}.url`);
    if (item["type"] === "date" && item["url"] !== undefined) {
      linkUrl(item["url"], `${itemPath}.url`);
    }
    if (item["type"] === "image" && item["image_url"] !== undefined) {
      httpUrl(item["image_url"], `${itemPath}.image_url`);
    }
  });
}

function linkUrl(value: unknown, path: string): void {
  const url = parsedUrl(value, path);
  if (
    url.protocol !== "http:" &&
    url.protocol !== "https:" &&
    !(url.protocol === "mailto:" && url.pathname.length > 0)
  ) {
    fail(path, "must use http, https, or mailto");
  }
}

function httpUrl(value: unknown, path: string): void {
  const text = assertText(value, path, 1, 3_000);
  const url = parsedUrl(text, path);
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    !HTTP_URL_RE.test(text) ||
    url.origin === "null"
  ) {
    fail(path, "must be an absolute HTTP(S) URL");
  }
}

function parsedUrl(value: unknown, path: string): URL {
  const text = assertText(value, path, 1, 3_000);
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      character === "<" ||
      character === ">" ||
      character === "|" ||
      WHITESPACE_RE.test(character) ||
      codePoint <= 31 ||
      codePoint === 127
    ) {
      fail(path, "contains forbidden URL characters");
    }
  }
  try {
    return new URL(text);
  } catch {
    return fail(path, "must be a parseable URL");
  }
}

function assertFiniteNumbers(value: unknown): void {
  walk(value, "$", (item) => {
    for (const child of Object.values(item)) {
      if (typeof child === "number" && !Number.isFinite(child)) {
        fail("$", "contains a non-finite number");
      }
    }
  });
}

function walk(
  value: unknown,
  path: string,
  visit: (value: UnknownRecord, path: string) => void,
): void {
  const pending: Array<{ readonly value: unknown; readonly path: string }> = [{ value, path }];
  const seen = new Set<object>();
  while (pending.length > 0) {
    const current = pending.pop();
    if (
      current === undefined ||
      typeof current.value !== "object" ||
      current.value === null ||
      seen.has(current.value)
    ) {
      continue;
    }
    seen.add(current.value);
    if (Array.isArray(current.value)) {
      current.value.forEach((child, index) =>
        pending.push({ value: child, path: `${current.path}[${String(index)}]` }),
      );
    } else {
      const item = current.value as UnknownRecord;
      visit(item, current.path);
      for (const [key, child] of Object.entries(item)) {
        pending.push({ value: child, path: `${current.path}.${key}` });
      }
    }
  }
}

function assertNestedText(value: unknown, path: string): void {
  assertText(record(value, path)["text"], `${path}.text`, 1);
}

function nonEmpty(value: unknown, path: string): ReadonlyArray<unknown> {
  const values = array(value, path);
  if (values.length === 0) fail(path, "must not be empty");
  return values;
}

function record(value: unknown, path: string): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(path, "must be an object");
  }
  return value as UnknownRecord;
}

function array(value: unknown, path: string): ReadonlyArray<unknown> {
  if (!Array.isArray(value)) fail(path, "must be an array");
  return value;
}

function keys(value: UnknownRecord, allowed: ReadonlyArray<string>, path: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, "is not an allowed property");
  }
}

function blockType(value: unknown, path: string): BlockType {
  if (typeof value !== "string" || !Object.hasOwn(BLOCK_KEYS, value)) {
    fail(path, "unsupported block type");
  }
  return value as BlockType;
}

function assertText(value: unknown, path: string, min: number, max?: number): string {
  if (typeof value !== "string") fail(path, "must be a string");
  if (value.length < min) fail(path, "must not be empty");
  if (max !== undefined && value.length > max) {
    fail(path, `must contain at most ${String(max)} characters`);
  }
  return value;
}

function finite(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(path, "must be a finite number");
  return value;
}

function atMost(value: number, max: number, path: string, name: string): void {
  if (value > max) fail(path, `${name} exceed ${String(max)}`);
}

function fail(path: string, message: string): never {
  throw new Error(`postability oracle: ${path}: ${message}`);
}

function assertNever(value: never): never {
  return fail("$", `unexpected value ${JSON.stringify(value)}`);
}
