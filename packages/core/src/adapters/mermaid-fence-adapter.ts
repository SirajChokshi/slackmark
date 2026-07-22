import type { Code, RootContent } from "mdast";

import type { Block, DataVisualizationBlock, ImageBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RecordingDegradationCollector } from "../budget/recording-degradation-collector.js";
import {
  CHART_LABEL_MAX_CHARS,
  CHART_POINTS_MAX,
  CHART_SEGMENTS_MAX,
  CHART_SERIES_MAX,
  CHART_TITLE_MAX_CHARS,
  IMAGE_URL_MAX_CHARS,
} from "../constants.js";
import type {
  ImageRenderer,
  MermaidChartParser,
  MermaidPieAst,
  MermaidXyChartAst,
  RenderRequest,
  SlackUploader,
} from "../types.js";

import { clampImageText, preformattedRichText, truncateLabel } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

export interface MermaidFenceAdapterDeps {
  readonly pieParser: MermaidChartParser;
  readonly xyParser: MermaidChartParser;
}

/**
 * Mermaid fences → data_visualization / image renderer / preformatted.
 */
export class MermaidFenceAdapter implements NodeAdapter {
  private readonly pieParser: MermaidChartParser;
  private readonly xyParser: MermaidChartParser;

  constructor(deps: MermaidFenceAdapterDeps) {
    this.pieParser = deps.pieParser;
    this.xyParser = deps.xyParser;
  }

  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "code" && (node.lang ?? "").toLowerCase() === "mermaid";
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const code = node as Code;
    const source = code.value;
    const kind = detectMermaidKind(source);
    const candidates: Candidate[] = [];

    // Probe native chart viability with a throwaway collector so plan-time
    // parse/limit failures are not recorded unless the native candidate emits.
    const probeCtx = ctx.withDegradations(new RecordingDegradationCollector());

    if (kind === "pie") {
      const parsed = this.pieParser.parse(source);
      if (parsed.ok && parsed.value.kind === "pie") {
        const probe = tryPieBlock(parsed.value, probeCtx);
        if (probe !== undefined) {
          const ast = parsed.value;
          candidates.push({
            requires: ["dataVisualization"],
            budget: { blocks: 1, chart: true },
            emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
              const block = tryPieBlock(ast, emitCtx);
              return block !== undefined ? [block] : [];
            },
          });
        }
      }
    } else if (kind === "xychart-beta") {
      const parsed = this.xyParser.parse(source);
      if (parsed.ok && parsed.value.kind === "xychart-beta") {
        const probe = tryXyBlock(parsed.value, probeCtx);
        if (probe !== undefined) {
          const ast = parsed.value;
          candidates.push({
            requires: ["dataVisualization"],
            budget: { blocks: 1, chart: true },
            emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
              const block = tryXyBlock(ast, emitCtx);
              return block !== undefined ? [block] : [];
            },
          });
        }
      }
    }

    candidates.push({
      budget: { blocks: 1 },
      emit: async (emitCtx: ConversionContext): Promise<ReadonlyArray<Block>> => {
        const rendered = await tryRenderers(source, emitCtx);
        if (rendered !== undefined) {
          return [rendered];
        }
        emitCtx.degradations.add({
          nodeType: "code.mermaid",
          from: kind,
          to: "rich_text_preformatted",
          reason: "No native chart / renderer image; emitting mermaid source",
          path: emitCtx.path,
        });
        return [preformattedMermaid(source, emitCtx)];
      },
    });

    return candidates;
  }
}

function detectMermaidKind(source: string): "pie" | "xychart-beta" | "other" {
  const first = source
    .split(/\r?\n/)
    .map((l) => l.replace(/%%[^\n]{0,500}/, "").trim())
    .find((l) => l.length > 0);
  if (first === undefined) {
    return "other";
  }
  if (/^pie\b/i.test(first)) {
    return "pie";
  }
  if (/^xychart-beta\b/i.test(first)) {
    return "xychart-beta";
  }
  return "other";
}

function tryPieBlock(
  ast: MermaidPieAst,
  ctx: ConversionContext,
): DataVisualizationBlock | undefined {
  if (ast.segments.length > CHART_SEGMENTS_MAX) {
    ctx.degradations.add({
      nodeType: "code.mermaid.pie",
      from: "data_visualization",
      to: "fallback",
      reason: `Pie has ${String(ast.segments.length)} segments (max ${String(CHART_SEGMENTS_MAX)})`,
      path: ctx.path,
    });
    return undefined;
  }
  const segments = ast.segments.map((s) => {
    const t = truncateLabel(s.label, CHART_LABEL_MAX_CHARS);
    if (t.truncated) {
      ctx.degradations.add({
        nodeType: "code.mermaid.pie",
        from: s.label,
        to: t.text,
        reason: "Pie label truncated to 20 chars",
        path: ctx.path,
      });
    }
    return { label: t.text, value: s.value };
  });
  const titleRaw =
    ast.title ??
    (ctx.precedingHeading !== undefined && ctx.precedingHeading.length > 0
      ? ctx.precedingHeading
      : "Chart");
  return {
    type: "data_visualization",
    title: truncateChartTitle(titleRaw, ctx, "code.mermaid.pie"),
    chart: { type: "pie", segments },
  };
}

function tryXyBlock(
  ast: MermaidXyChartAst,
  ctx: ConversionContext,
): DataVisualizationBlock | undefined {
  const categories = ast.categories.map((c) => {
    const t = truncateLabel(c, CHART_LABEL_MAX_CHARS);
    if (t.truncated) {
      ctx.degradations.add({
        nodeType: "code.mermaid.xychart",
        from: c,
        to: t.text,
        reason: "Category label truncated to 20 chars",
        path: ctx.path,
      });
    }
    return t.text;
  });

  if (categories.length > CHART_POINTS_MAX) {
    ctx.degradations.add({
      nodeType: "code.mermaid.xychart",
      from: "data_visualization",
      to: "fallback",
      reason: `xychart has ${String(categories.length)} points (max ${String(CHART_POINTS_MAX)})`,
      path: ctx.path,
    });
    return undefined;
  }

  let chartType: "bar" | "line" = "bar";
  let seriesValues = ast.bars;
  if (ast.bars.length > 0 && ast.lines.length > 0) {
    ctx.degradations.add({
      nodeType: "code.mermaid.xychart",
      from: "mixed bar+line",
      to: "bar",
      reason: "Slack charts are single-type; preferring bar",
      path: ctx.path,
    });
  } else if (ast.bars.length === 0) {
    chartType = "line";
    seriesValues = ast.lines;
  }

  if (seriesValues.length === 0 || seriesValues.length > CHART_SERIES_MAX) {
    ctx.degradations.add({
      nodeType: "code.mermaid.xychart",
      from: "data_visualization",
      to: "fallback",
      reason: `Invalid series count (${String(seriesValues.length)})`,
      path: ctx.path,
    });
    return undefined;
  }

  for (const [i, values] of seriesValues.entries()) {
    if (values.length !== categories.length) {
      ctx.degradations.add({
        nodeType: "code.mermaid.xychart",
        from: `series[${String(i)}].length=${String(values.length)}`,
        to: `categories.length=${String(categories.length)}`,
        reason: "xychart series length mismatched categories; padded/truncated by index",
        path: ctx.path,
      });
    }
  }
  const series = seriesValues.map((values, i) => ({
    name: truncateLabel(`Series ${String(i + 1)}`, CHART_LABEL_MAX_CHARS).text,
    data: categories.map((label, idx) => ({
      label,
      value: values[idx] ?? 0,
    })),
  }));

  const titleRaw =
    ast.title ??
    (ctx.precedingHeading !== undefined && ctx.precedingHeading.length > 0
      ? ctx.precedingHeading
      : "Chart");

  return {
    type: "data_visualization",
    title: truncateChartTitle(titleRaw, ctx, "code.mermaid.xychart"),
    chart: {
      type: chartType,
      series,
      axis_config: {
        categories,
        x_label:
          ast.xLabel !== undefined
            ? truncateChartTitle(ast.xLabel, ctx, "code.mermaid.xychart")
            : undefined,
        y_label:
          ast.yLabel !== undefined
            ? truncateChartTitle(ast.yLabel, ctx, "code.mermaid.xychart")
            : undefined,
      },
    },
  };
}

function truncateChartTitle(raw: string, ctx: ConversionContext, nodeType: string): string {
  const t = truncateLabel(raw, CHART_TITLE_MAX_CHARS);
  if (t.truncated) {
    ctx.degradations.add({
      nodeType,
      from: raw,
      to: t.text,
      reason: `Chart title truncated to ${String(CHART_TITLE_MAX_CHARS)} chars`,
      path: ctx.path,
    });
  }
  return t.text;
}

async function tryRenderers(
  source: string,
  ctx: ConversionContext,
): Promise<ImageBlock | undefined> {
  const req: RenderRequest = {
    lang: "mermaid",
    source,
    altText: "mermaid diagram",
  };
  for (const renderer of ctx.config.renderers) {
    if (!renderer.canRender(req)) {
      continue;
    }
    // Renderer/uploader failures must stay scoped to this node: without the
    // catch they propagate to the converter's top-level guard, which degrades
    // the ENTIRE document to a plain-text section.
    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(req);
    } catch (err) {
      ctx.degradations.add({
        nodeType: "code.mermaid",
        from: "image.render",
        to: "skip",
        reason: `Renderer failed: ${err instanceof Error ? err.message : String(err)}`,
        path: ctx.path,
      });
      continue;
    }
    if (result === null) {
      continue;
    }
    if (result.kind === "url") {
      if (result.imageUrl.length > IMAGE_URL_MAX_CHARS) {
        ctx.degradations.add({
          nodeType: "code.mermaid",
          from: "image.url",
          to: "skip",
          reason: "Renderer URL exceeds 3000 chars",
          path: ctx.path,
        });
        continue;
      }
      return {
        type: "image",
        image_url: result.imageUrl,
        alt_text: clampImageText(result.altText, ctx, "alt_text"),
      };
    }
    const uploader: SlackUploader | undefined = ctx.config.uploader;
    if (uploader === undefined) {
      ctx.degradations.add({
        nodeType: "code.mermaid",
        from: "image.bytes",
        to: "skip",
        reason: "Bytes renderer requires options.uploader",
        path: ctx.path,
      });
      continue;
    }
    let uploaded: { readonly fileId: string };
    try {
      uploaded = await uploader.upload(result);
    } catch (err) {
      ctx.degradations.add({
        nodeType: "code.mermaid",
        from: "image.bytes",
        to: "skip",
        reason: `Slack upload failed: ${err instanceof Error ? err.message : String(err)}`,
        path: ctx.path,
      });
      continue;
    }
    return {
      type: "image",
      alt_text: clampImageText(result.altText, ctx, "alt_text"),
      slack_file: { id: uploaded.fileId },
    };
  }
  return undefined;
}

function preformattedMermaid(source: string, ctx: ConversionContext): RichTextBlock {
  const withLang = ctx.config.capabilities.preformattedLanguage;
  if (!withLang) {
    ctx.degradations.add({
      nodeType: "code.mermaid",
      from: "preformatted.language",
      to: "preformatted",
      reason: "preformattedLanguage capability unavailable; omitting language",
      path: ctx.path,
    });
  }
  return preformattedRichText(source, withLang ? "mermaid" : undefined);
}
