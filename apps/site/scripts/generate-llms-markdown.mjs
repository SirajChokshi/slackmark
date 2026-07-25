#!/usr/bin/env node
/**
 * Writes the Markdown representation of the docs into the static build output:
 *
 *   dist/public/<package>/docs/<slug>.md   one file per documentation page
 *   dist/public/llms.txt                   curated index (llmstxt.org format)
 *   dist/public/llms-full.txt              every page concatenated
 *
 * Runs after `waku build`, from the same MDX the HTML renders, so the Markdown
 * cannot drift from the pages. There is no parallel copy of the content.
 *
 * MDX is not Markdown: the pages import components and the components carry
 * meaning. Dumping the raw MDX would ship `import` lines and `<ConvertExample>`
 * tags where the reader expects content, so every component is replaced by the
 * text it stands for (see COMPONENTS below). An unrecognized component, prop,
 * or expression fails the build rather than silently vanishing from the output.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createConverter } from "slackmark";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";

const SITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = path.join(SITE_ROOT, "src/docs");
const OUT_ROOT = path.join(SITE_ROOT, "dist/public");

/**
 * Absolute origin for the links in llms.txt, which is read detached from the
 * URL it was fetched from. Vercel exposes the production hostname at build
 * time; without it the links stay root-relative, which still resolves for a
 * client that fetched the file over HTTP.
 */
const productionUrl = process.env["VERCEL_PROJECT_PRODUCTION_URL"];
const ORIGIN = productionUrl === undefined ? "" : `https://${productionUrl}`;

const converter = createConverter();

/** The committed recordings the rasterization pages replay. */
const { rasterExamples } = await import(
  pathToFileURL(path.join(SITE_ROOT, "src/generated/raster-examples.ts")).href
);

/** Fence meta the reader needs. `snippet`/`region`/`note` are build metadata. */
const READER_META_KEYS = new Set(["title", "source"]);
const META_PAIR_RE = /(\w+)=(?:"([^"]*)"|(\S+))/gu;

// ---------------------------------------------------------------------------
// MDX expression evaluation
// ---------------------------------------------------------------------------

/**
 * Values of props like `source={DATA_TABLE_SOURCE}` live in sibling modules, so
 * the estree behind each prop is evaluated against the page's own imports.
 * Deliberately tiny: it covers the literals and identifiers the docs use today
 * and throws on anything else, so a new expression shape gets looked at.
 */
function evaluateExpression(node, bindings, where) {
  switch (node.type) {
    case "Program": {
      const [statement] = node.body;
      if (statement === undefined) {
        throw new Error(`${where}: empty expression`);
      }
      return evaluateExpression(statement, bindings, where);
    }
    case "ExpressionStatement":
      return evaluateExpression(node.expression, bindings, where);
    case "Literal":
      return node.value;
    case "TemplateLiteral": {
      if (node.expressions.length > 0) {
        throw new Error(`${where}: template literals with interpolation are not supported`);
      }
      return node.quasis.map((quasi) => quasi.value.cooked).join("");
    }
    case "Identifier": {
      if (!(node.name in bindings)) {
        throw new Error(`${where}: unresolved identifier "${node.name}"`);
      }
      return bindings[node.name];
    }
    case "UnaryExpression": {
      const argument = evaluateExpression(node.argument, bindings, where);
      if (node.operator === "-") {
        return -argument;
      }
      throw new Error(`${where}: unsupported unary operator "${node.operator}"`);
    }
    case "BinaryExpression": {
      if (node.operator !== "+") {
        throw new Error(`${where}: unsupported binary operator "${node.operator}"`);
      }
      return (
        evaluateExpression(node.left, bindings, where) +
        evaluateExpression(node.right, bindings, where)
      );
    }
    case "ArrayExpression":
      return node.elements.map((element) => evaluateExpression(element, bindings, where));
    case "ObjectExpression": {
      const out = {};
      for (const property of node.properties) {
        if (property.type !== "Property" || property.computed) {
          throw new Error(`${where}: unsupported object property`);
        }
        const key = property.key.type === "Identifier" ? property.key.name : property.key.value;
        out[key] = evaluateExpression(property.value, bindings, where);
      }
      return out;
    }
    default:
      throw new Error(`${where}: cannot evaluate ${node.type} in an MDX prop`);
  }
}

/**
 * Imported values the transforms need. Component imports are skipped: the
 * components are replaced wholesale, and their modules are TSX that Node
 * cannot load. Everything else is a plain data module imported for real, so a
 * payload the docs render and a payload this script prints cannot disagree.
 */
async function collectBindings(tree, filePath) {
  const bindings = {};
  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") {
      continue;
    }
    for (const declaration of node.data.estree.body) {
      if (declaration.type !== "ImportDeclaration") {
        throw new Error(`${filePath}: only import declarations are supported in MDX`);
      }
      const wanted = declaration.specifiers.filter(
        (specifier) => !(specifier.local.name in COMPONENTS),
      );
      if (wanted.length === 0) {
        continue;
      }
      const specifier = declaration.source.value;
      if (!specifier.startsWith(".")) {
        throw new Error(`${filePath}: cannot resolve values from package import "${specifier}"`);
      }
      const modulePath = path.resolve(path.dirname(filePath), specifier).replace(/\.js$/u, ".ts");
      const loaded = await import(pathToFileURL(modulePath).href);
      for (const entry of wanted) {
        if (entry.type !== "ImportSpecifier") {
          throw new Error(`${filePath}: only named imports are supported`);
        }
        bindings[entry.local.name] = loaded[entry.imported.name];
      }
    }
  }
  return bindings;
}

// ---------------------------------------------------------------------------
// mdast helpers
// ---------------------------------------------------------------------------

function paragraph(children) {
  return { type: "paragraph", children };
}

function text(value) {
  return { type: "text", value };
}

function strong(value) {
  return { type: "strong", children: [text(value)] };
}

function code(lang, value, meta) {
  return { type: "code", lang, meta: meta ?? null, value };
}

function jsonCode(value) {
  return code("json", JSON.stringify(value, null, 2));
}

/** Mirrors the degradation line the figures print under every live example. */
function degradationList(degradations) {
  if (degradations.length === 0) {
    return [];
  }
  return [
    paragraph([strong("Degradations recorded:")]),
    {
      type: "list",
      ordered: false,
      spread: false,
      children: degradations.map((degradation) => ({
        type: "listItem",
        spread: false,
        children: [
          paragraph([
            { type: "inlineCode", value: degradation.nodeType },
            text(" "),
            { type: "inlineCode", value: degradation.from },
            text(" → "),
            { type: "inlineCode", value: degradation.to },
            text(` — ${degradation.reason} at `),
            { type: "inlineCode", value: degradation.path },
          ]),
        ],
      })),
    },
  ];
}

// ---------------------------------------------------------------------------
// Component transforms
// ---------------------------------------------------------------------------

/**
 * One entry per component the docs use in MDX. `props` is the complete set of
 * props the transform knows about; an unlisted prop throws, so a doc that
 * starts passing something meaningful cannot lose it silently here.
 */
const COMPONENTS = {
  /** A standing note reads as a blockquote, which is what it is. */
  Callout: {
    props: ["title"],
    async render({ title = "Posting rules" }, children) {
      return [
        {
          type: "blockquote",
          children: [paragraph([strong(title)]), ...(await transformNodes(children))],
        },
      ];
    },
  },

  /** Purely a side-by-side layout; the figures inside carry all the meaning. */
  ExampleGrid: {
    props: [],
    async render(_props, children) {
      return transformNodes(children);
    },
  },

  /**
   * The figure shows markdown, the Slack render of it, and the Block Kit JSON
   * behind that render. The render is a picture, but the JSON it draws is the
   * same data, so the conversion is run here and its output printed.
   */
  ConvertExample: {
    props: ["source", "options", "previewHeight"],
    async render({ source, options }) {
      const result = await converter.convert(source, options);
      return [
        paragraph([
          strong("Example — Markdown input:"),
          ...(options === undefined
            ? []
            : [
                text(" converted with options "),
                { type: "inlineCode", value: JSON.stringify(options) },
              ]),
        ]),
        code("markdown", source),
        paragraph([strong("Converted to Block Kit:")]),
        jsonCode(result.blocks),
        ...degradationList(result.degradations),
      ];
    },
  },

  /**
   * The figure renders a Block Kit payload; the payload is the content and the
   * render is a picture of it. Theme and surface change only the picture, so
   * they survive as a label rather than as different output.
   */
  BlockKitExample: {
    props: ["data", "label", "showActions", "surface", "theme", "withResolvers"],
    async render({ data, label, surface, theme, withResolvers }) {
      const payload = typeof data === "string" ? JSON.parse(data) : data;
      const variant =
        label ??
        [
          surface === undefined ? undefined : `surface="${surface}"`,
          theme === undefined ? undefined : `theme="${theme}"`,
          withResolvers === true ? "with resolvers" : undefined,
        ]
          .filter((entry) => entry !== undefined)
          .join(", ");
      return [
        paragraph([
          strong(variant === "" ? "Block Kit payload:" : `Block Kit payload — ${variant}:`),
        ]),
        jsonCode(payload),
      ];
    },
  },

  /**
   * Replays a committed recording of a real slackmark-node run, because
   * Chromium cannot rasterize in a browser. The recording holds the markdown
   * and the blocks; only the picture cannot cross into text.
   */
  RasterExample: {
    props: ["id", "previewHeight"],
    async render({ id }) {
      const example = rasterExamples[id];
      if (example === undefined) {
        throw new Error(`Unknown raster example: ${id}`);
      }
      return [
        paragraph([strong("Example — Markdown input:")]),
        code("markdown", example.markdown),
        paragraph([
          strong("Converted to Block Kit:"),
          text(
            ` ${example.caption} Recorded from a real slackmark-node run rather than produced live; the rasterized image itself is not reproduced here.`,
          ),
        ]),
        jsonCode(example.blocks),
        ...degradationList(example.degradations),
      ];
    },
  },
};

// ---------------------------------------------------------------------------
// Tree transform
// ---------------------------------------------------------------------------

async function transformNodes(nodes) {
  const out = [];
  for (const node of nodes) {
    out.push(...(await transformNode(node)));
  }
  return out;
}

async function transformNode(node) {
  if (node.type === "yaml" || node.type === "mdxjsEsm") {
    return [];
  }

  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    const component = node.name === null ? undefined : COMPONENTS[node.name];
    if (component === undefined) {
      throw new Error(`No Markdown equivalent defined for <${node.name ?? "fragment"}>`);
    }
    const props = readProps(node, component.props);
    return component.render(props, node.children);
  }

  if (node.type === "code") {
    return [code(node.lang, node.value, readerMeta(node.meta))];
  }

  if (Array.isArray(node.children)) {
    return [{ ...node, children: await transformNodes(node.children) }];
  }
  return [node];
}

function readProps(node, allowed) {
  const props = {};
  for (const attribute of node.attributes) {
    if (attribute.type !== "mdxJsxAttribute") {
      throw new Error(`<${node.name}>: prop spreads are not supported`);
    }
    if (!allowed.includes(attribute.name)) {
      throw new Error(`<${node.name}>: unknown prop "${attribute.name}"`);
    }
    props[attribute.name] =
      attribute.value === null || typeof attribute.value === "string"
        ? (attribute.value ?? true)
        : evaluateExpression(
            attribute.value.data.estree,
            currentBindings,
            `<${node.name} ${attribute.name}>`,
          );
  }
  return props;
}

/** Keeps the meta the HTML shows in its fence header, drops the verifier's. */
function readerMeta(meta) {
  if (meta === null || meta === undefined || meta === "") {
    return null;
  }
  const kept = [];
  for (const match of meta.matchAll(META_PAIR_RE)) {
    const key = match[1];
    if (READER_META_KEYS.has(key)) {
      kept.push(`${key}="${match[2] ?? match[3]}"`);
    }
  }
  return kept.length === 0 ? null : kept.join(" ");
}

// ---------------------------------------------------------------------------
// Page pipeline
// ---------------------------------------------------------------------------

const parser = unified().use(remarkParse).use(remarkFrontmatter).use(remarkGfm).use(remarkMdx);
const serializer = unified()
  .use(remarkStringify, {
    bullet: "-",
    emphasis: "_",
    fences: true,
    resourceLink: false,
    rule: "-",
  })
  .use(remarkGfm);

/**
 * Props are evaluated against the bindings of the page being transformed. One
 * page is processed at a time, so a module-level handle is enough and keeps the
 * transform signature from growing a context parameter it would only forward.
 */
let currentBindings = {};

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---/u;
const FRONTMATTER_FIELD_RE = /^(\w+):\s*(.*)$/u;

function readFrontmatter(source, filePath) {
  const block = FRONTMATTER_RE.exec(source);
  if (block === null) {
    throw new Error(`${filePath}: missing frontmatter`);
  }
  const fields = {};
  for (const line of block[1].split("\n")) {
    const field = FRONTMATTER_FIELD_RE.exec(line);
    if (field !== null) {
      fields[field[1]] = field[2].replace(/^["']|["']$/gu, "");
    }
  }
  if (fields["title"] === undefined) {
    throw new Error(`${filePath}: frontmatter is missing title`);
  }
  return fields;
}

async function renderPage(filePath) {
  const source = await readFile(filePath, "utf8");
  const frontmatter = readFrontmatter(source, filePath);
  const tree = parser.parse(source);
  currentBindings = await collectBindings(tree, filePath);
  const children = await transformNodes(tree.children);
  const markdown = serializer.stringify({ type: "root", children });

  const relative = path.relative(DOCS_ROOT, filePath).replaceAll("\\", "/");
  const [packageId, ...slugParts] = relative.replace(/\.mdx$/u, "").split("/");
  return {
    packageId,
    slug: slugParts.join("/"),
    section: slugParts.length > 1 ? slugParts[0] : "",
    href: `/${packageId}/docs/${slugParts.join("/")}`,
    title: frontmatter["title"],
    description: frontmatter["description"],
    order: frontmatter["order"] === undefined ? 100 : Number(frontmatter["order"]),
    markdown,
  };
}

async function walkDocs(directory) {
  const out = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkDocs(target)));
    } else if (entry.name.endsWith(".mdx")) {
      out.push(target);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Index files
// ---------------------------------------------------------------------------

const PACKAGE_BLURBS = {
  slackmark:
    "Compile Markdown — CommonMark and GFM plus Slack extensions — to Slack Block Kit JSON.",
  "react-blockkit": "Render Slack Block Kit JSON in React, the way Slack renders it.",
};

const SECTION_LABELS = { reference: "API reference" };

function sectionLabel(section) {
  if (section === "") {
    return "Overview";
  }
  const known = SECTION_LABELS[section];
  if (known !== undefined) {
    return known;
  }
  const words = section.split("-");
  return `${words[0][0].toUpperCase()}${words[0].slice(1)}${words.length > 1 ? ` ${words.slice(1).join(" ")}` : ""}`;
}

/** Same two rules the site nav sorts by: frontmatter order, then title. */
function comparePages(a, b) {
  return a.order === b.order ? a.title.localeCompare(b.title) : a.order - b.order;
}

/**
 * Reading order, matching the site nav: pages grouped into their section, and
 * sections ordered by the earliest page they hold.
 */
function groupIntoSections(pages) {
  const sections = new Map();
  for (const page of pages.toSorted(comparePages)) {
    const existing = sections.get(page.section);
    if (existing === undefined) {
      sections.set(page.section, { label: sectionLabel(page.section), pages: [page] });
    } else {
      existing.pages.push(page);
    }
  }
  return [...sections.values()];
}

function buildLlmsTxt(pages) {
  const lines = [
    "# Slackmark",
    "",
    "> Slackmark turns the Markdown an LLM writes into Slack Block Kit JSON, and renders",
    "> Block Kit JSON in React. Two independent packages, documented together.",
    "",
    "`slackmark` is a universal-JavaScript compiler: it performs no I/O and returns blocks,",
    "a plain-text fallback, and a record of everything that fell back or was truncated.",
    "`react-blockkit` renders any Block Kit payload as React components.",
    "",
    "Every page below is also served as Markdown at the same URL with `.md` appended, and",
    "the whole documentation set is concatenated at [/llms-full.txt](/llms-full.txt).",
    "",
  ];

  for (const [packageId, blurb] of Object.entries(PACKAGE_BLURBS)) {
    lines.push(`## ${packageId}`, "", blurb, "");
    for (const section of groupIntoSections(pages.filter((p) => p.packageId === packageId))) {
      lines.push(`### ${section.label}`, "");
      for (const page of section.pages) {
        lines.push(`- [${page.title}](${ORIGIN}${page.href}.md): ${page.description}`);
      }
      lines.push("");
    }
  }

  lines.push(
    "## Source",
    "",
    "- [Repository](https://github.com/SirajChokshi/slackmark): packages, tests, and the source of these pages.",
    "",
  );
  return lines.join("\n");
}

function buildLlmsFullTxt(pages) {
  const parts = [
    "# Slackmark documentation",
    "",
    "> Every documentation page for `slackmark` and `react-blockkit`, concatenated.",
    "> Generated from the same MDX sources the website renders.",
    "",
    "Individual pages are served at their own URLs with `.md` appended; the curated index",
    "is at [/llms.txt](/llms.txt).",
    "",
  ];
  for (const page of pages) {
    parts.push("---", "", `Source: ${ORIGIN}${page.href}`, "", page.markdown.trimEnd(), "");
  }
  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const files = (await walkDocs(DOCS_ROOT)).toSorted();
const pages = [];
for (const file of files) {
  pages.push(await renderPage(file));
}

/** One reading order for every artifact: the site nav's, package by package. */
const ordered = Object.keys(PACKAGE_BLURBS).flatMap((packageId) =>
  groupIntoSections(pages.filter((page) => page.packageId === packageId)).flatMap(
    (section) => section.pages,
  ),
);
if (ordered.length !== pages.length) {
  throw new Error("A docs page belongs to a package with no entry in PACKAGE_BLURBS");
}

let bytes = 0;
for (const page of ordered) {
  const target = path.join(OUT_ROOT, `${page.href.slice(1)}.md`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, page.markdown, "utf8");
  bytes += page.markdown.length;
}

// `/<package>/docs` renders the package's first page, so its Markdown is that
// page's. Without this, negotiating on the section root would 404.
for (const packageId of Object.keys(PACKAGE_BLURBS)) {
  const first = ordered.find((page) => page.packageId === packageId);
  if (first === undefined) {
    throw new Error(`PACKAGE_BLURBS lists "${packageId}", which has no docs pages`);
  }
  await writeFile(path.join(OUT_ROOT, packageId, "docs.md"), first.markdown, "utf8");
}

const llmsTxt = buildLlmsTxt(ordered);
const llmsFullTxt = buildLlmsFullTxt(ordered);
await writeFile(path.join(OUT_ROOT, "llms.txt"), llmsTxt, "utf8");
await writeFile(path.join(OUT_ROOT, "llms-full.txt"), llmsFullTxt, "utf8");

process.stdout.write(
  `generate-llms-markdown: ${String(ordered.length)} pages ` +
    `(${String(Math.round(bytes / 1024))} kB), llms.txt ${String(Math.round(llmsTxt.length / 1024))} kB, ` +
    `llms-full.txt ${String(Math.round(llmsFullTxt.length / 1024))} kB\n`,
);
