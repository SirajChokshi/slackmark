import type { BlockContent, Link, Root, RootContent } from "mdast";

import {
  ConfigurationError,
  GfmTableParseComplexityError,
  RemarkMarkdownParser,
  type Block,
  type Candidate,
  type ConversionContext,
  type MarkdownParser,
  type NodeAdapter,
  type OperationDeadlineExceededError,
  type ParserOptions,
  type PlainTextRenderer,
} from "../../src/index.js";

export class CountingParser implements MarkdownParser {
  calls = 0;
  private readonly parser: RemarkMarkdownParser;

  constructor() {
    this.parser = new RemarkMarkdownParser();
  }

  parse(markdown: string, options: ParserOptions): Promise<Root> {
    this.calls += 1;
    return this.parser.parse(markdown, options);
  }
}

export class DeadlineExpiringParser implements MarkdownParser {
  calls = 0;
  private readonly expire: () => void;
  private readonly parser: RemarkMarkdownParser;

  constructor(expire: () => void) {
    this.expire = expire;
    this.parser = new RemarkMarkdownParser();
  }

  parse(markdown: string, options: ParserOptions): Promise<Root> {
    this.calls += 1;
    this.expire();
    return this.parser.parse(markdown, options);
  }
}

export class DeadlineExpiringComplexityParser implements MarkdownParser {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    this.expire();
    return Promise.reject(new GfmTableParseComplexityError("cells", 1, 10_001, 10_000));
  }
}

export class FutureTaskNodeParser implements MarkdownParser {
  private readonly futureNode: BlockContent;

  constructor(futureNode: unknown = { type: "futureBlock", value: "future readable" }) {
    this.futureNode = futureNode as BlockContent;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve({
      type: "root",
      children: [
        {
          type: "list",
          ordered: false,
          start: null,
          spread: true,
          children: [
            {
              type: "listItem",
              checked: false,
              spread: true,
              children: [
                {
                  type: "paragraph",
                  children: [{ type: "text", value: "known" }],
                },
                this.futureNode,
              ],
            },
          ],
        },
      ],
    });
  }
}

export class OmittedTitleSlackLinkParser implements MarkdownParser {
  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    const urlAndFirstWord = "https://e.test|two";
    const linkStart = 1;
    const linkEnd = linkStart + urlAndFirstWord.length;
    return Promise.resolve({
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [
            {
              type: "text",
              value: "<",
              position: position(0, linkStart),
            },
            {
              type: "link",
              url: urlAndFirstWord,
              children: [
                {
                  type: "text",
                  value: urlAndFirstWord,
                  position: position(linkStart, linkEnd),
                },
              ],
              position: position(linkStart, linkEnd),
            },
            {
              type: "text",
              value: " words>",
              position: position(linkEnd, linkEnd + 7),
            },
          ],
        },
      ],
    });
  }
}

export class PositionlessPipeLinkParser implements MarkdownParser {
  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    const link: Link = {
      type: "link",
      url: "https://e.test|bad",
      children: [{ type: "text", value: "label" }],
    };
    return Promise.resolve({
      type: "root",
      children: [{ type: "paragraph", children: [link] }],
    });
  }
}

export class DeadlineExpiringAdapter implements NodeAdapter {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(_node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    return [
      {
        budget: { blocks: 1 },
        emit: (): ReadonlyArray<Block> => {
          this.expire();
          return [
            {
              type: "section",
              text: { type: "mrkdwn", text: "final adapter" },
            },
          ];
        },
      },
    ];
  }
}

export class RejectingDeadlineAdapter implements NodeAdapter {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  match(): boolean {
    return true;
  }

  plan(): ReadonlyArray<Candidate> {
    return [
      {
        emit: (): Promise<ReadonlyArray<Block>> => {
          this.expire();
          return Promise.reject(new Error("adapter rejected"));
        },
      },
    ];
  }
}

export class RecordingPlainTextRenderer implements PlainTextRenderer {
  readonly blocks: Array<ReadonlyArray<Block>>;
  renderCalls: number;
  renderFromBlocksCalls: number;

  constructor() {
    this.blocks = [];
    this.renderCalls = 0;
    this.renderFromBlocksCalls = 0;
  }

  render(_markdown: string): string {
    this.renderCalls += 1;
    return "custom markdown projection";
  }

  renderFromBlocks(blocks: ReadonlyArray<Block>): string {
    this.renderFromBlocksCalls += 1;
    this.blocks.push(blocks);
    return "custom block projection";
  }
}

export class DeadlineExpiringPlainTextRenderer implements PlainTextRenderer {
  renderFromBlocksCalls: number;
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.renderFromBlocksCalls = 0;
    this.expire = expire;
  }

  render(markdown: string): string {
    return markdown;
  }

  renderFromBlocks(_blocks: ReadonlyArray<Block>): string {
    this.renderFromBlocksCalls += 1;
    this.expire();
    return "custom block projection";
  }
}

export class DeadlineConfigurationPlainTextRenderer implements PlainTextRenderer {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  render(_markdown: string): string {
    this.expire();
    throw new ConfigurationError("source projection failed", {
      code: "plain_config",
      stage: "fallback",
    });
  }

  renderFromBlocks(_blocks: ReadonlyArray<Block>): string {
    this.expire();
    throw new ConfigurationError("block projection failed", {
      code: "plain_config",
      stage: "fallback",
    });
  }
}

export class OperationThrowingPlainTextRenderer implements PlainTextRenderer {
  private readonly error: OperationDeadlineExceededError;

  constructor(error: OperationDeadlineExceededError) {
    this.error = error;
  }

  render(_markdown: string): string {
    throw this.error;
  }

  renderFromBlocks(_blocks: ReadonlyArray<Block>): string {
    throw this.error;
  }
}

export function richTextLinks(
  blocks: ReadonlyArray<Block>,
): Array<{ readonly url: string; readonly text: string | undefined }> {
  const links: Array<{ readonly url: string; readonly text: string | undefined }> = [];
  for (const block of blocks) {
    if (block.type !== "rich_text") {
      continue;
    }
    for (const element of block.elements) {
      for (const inline of "elements" in element ? element.elements : []) {
        if (inline.type === "link") {
          links.push({ url: inline.url, text: inline.text });
        }
      }
    }
  }
  return links;
}

function position(
  start: number,
  end: number,
): {
  readonly start: { readonly line: number; readonly column: number; readonly offset: number };
  readonly end: { readonly line: number; readonly column: number; readonly offset: number };
} {
  return {
    start: { line: 1, column: start + 1, offset: start },
    end: { line: 1, column: end + 1, offset: end },
  };
}
