import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { assertNever } from "./assert-never.js";
import {
  AlertBlock,
  CardBlock,
  CarouselBlock,
  DataTableBlock,
  PlanBlock,
  TableBlock,
  TaskCardBlock,
} from "./blocks/AdvancedBlocks.js";
import { DataVisualizationBlock } from "./blocks/Charts.js";
import {
  ContextBlock,
  DividerBlock,
  FileBlock,
  Frame,
  HeaderBlock,
  ImageBlock,
  MarkdownBlock,
  RichTextBlock,
  SectionBlock,
  VideoBlock,
} from "./blocks/BasicBlocks.js";
import { ActionsBlock, ContextActionsBlock, InputBlock } from "./blocks/InteractiveBlocks.js";
import { BLOCK_TYPES } from "./constants.js";
import { ImageElement } from "./elements/Elements.js";
import { ChevronRightIcon } from "./icons.js";
import { blockIdentifier, discriminator, fallbackLabel, isRecord } from "./runtime.js";
import { joinClassNames, styles } from "./styles.js";
import { RichText } from "./text/RichText.js";
import type { BlockComponentProps, ContainerBlockData, RenderableBlock } from "./types.js";

export type BlockProps = BlockComponentProps<RenderableBlock>;

interface RuntimeBlockProps {
  readonly block: unknown;
  readonly className?: string | undefined;
  readonly path?: string | undefined;
}

const BLOCK_TYPE_SET: ReadonlySet<string> = new Set(BLOCK_TYPES);

function isKnownBlock(value: unknown): value is RenderableBlock {
  const type = discriminator(value);
  return type !== undefined && BLOCK_TYPE_SET.has(type);
}

export function RuntimeBlock({
  block,
  className,
  path = "block",
}: RuntimeBlockProps): ReactElement {
  const runtimeType = discriminator(block);
  if (!isKnownBlock(block)) {
    const sx = stylex.props(styles.block, styles.unhandled);
    return (
      <div
        {...sx}
        className={joinClassNames(sx.className, className)}
        data-block-type={runtimeType ?? "unknown"}
        data-unhandled-block
        role="note"
      >
        {fallbackLabel(block, "Slack block")}
      </div>
    );
  }

  switch (block.type) {
    case "actions":
      return <ActionsBlock block={block} className={className} path={path} />;
    case "alert":
      return <AlertBlock block={block} className={className} path={path} />;
    case "card":
      return <CardBlock block={block} className={className} path={path} />;
    case "carousel":
      return <CarouselBlock block={block} className={className} path={path} />;
    case "container":
      return <ContainerBlock block={block} className={className} path={path} />;
    case "context":
      return <ContextBlock block={block} className={className} path={path} />;
    case "context_actions":
      return <ContextActionsBlock block={block} className={className} path={path} />;
    case "data_table":
      return <DataTableBlock block={block} className={className} path={path} />;
    case "data_visualization":
      return <DataVisualizationBlock block={block} className={className} path={path} />;
    case "divider":
      return <DividerBlock block={block} className={className} path={path} />;
    case "file":
      return <FileBlock block={block} className={className} path={path} />;
    case "header":
      return <HeaderBlock block={block} className={className} path={path} />;
    case "image":
      return <ImageBlock block={block} className={className} path={path} />;
    case "input":
      return <InputBlock block={block} className={className} path={path} />;
    case "markdown":
      return <MarkdownBlock block={block} className={className} path={path} />;
    case "plan":
      return <PlanBlock block={block} className={className} path={path} />;
    case "rich_text":
      return <RichTextBlock block={block} className={className} path={path} />;
    case "section":
      return <SectionBlock block={block} className={className} path={path} />;
    case "table":
      return <TableBlock block={block} className={className} path={path} />;
    case "task_card":
      return <TaskCardBlock block={block} className={className} path={path} />;
    case "video":
      return <VideoBlock block={block} className={className} path={path} />;
    default:
      return assertNever(block);
  }
}

export function Block(props: BlockProps): ReactElement {
  return <RuntimeBlock {...props} />;
}

// ContainerBlock lives beside the dispatch (not in AdvancedBlocks) because its
// legal children re-enter RuntimeBlock — anywhere else would be a cycle.

const CONTAINER_CHILD_TYPES = {
  actions: true,
  context: true,
  divider: true,
  file: true,
  header: true,
  image: true,
  input: true,
  rich_text: true,
  section: true,
  table: true,
  video: true,
} as const satisfies Readonly<Record<ContainerBlockData["child_blocks"][number]["type"], true>>;

function isContainerChildBlock(
  value: unknown,
): value is ContainerBlockData["child_blocks"][number] {
  const type = discriminator(value);
  return type !== undefined && type in CONTAINER_CHILD_TYPES;
}

function ContainerHeaderContents({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  const title: unknown = block.title;
  const subtitle: unknown = block.subtitle;
  return (
    <>
      {block.icon === undefined ? null : <ImageElement element={block.icon} variant="cardIcon" />}
      <div>
        {block.rich_text_title === undefined ? (
          block.title === undefined ? null : (
            <strong>
              {isRecord(title) && typeof title["text"] === "string"
                ? title["text"]
                : fallbackLabel(title, "container title")}
            </strong>
          )
        ) : (
          <RichText block={block.rich_text_title} path={`${path}.rich_text_title`} />
        )}
        {block.subtitle === undefined ? null : (
          <div {...stylex.props(styles.smallText)}>
            {isRecord(subtitle) && typeof subtitle["text"] === "string"
              ? subtitle["text"]
              : fallbackLabel(subtitle, "container subtitle")}
          </div>
        )}
      </div>
    </>
  );
}

function ContainerBody({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  const children: unknown = block.child_blocks;
  return (
    <div {...stylex.props(styles.containerBody)}>
      {Array.isArray(children)
        ? children.map((child, index) =>
            isContainerChildBlock(child) ? (
              <RuntimeBlock
                block={child}
                key={`${discriminator(child) ?? "unknown"}-${
                  blockIdentifier(child) ?? "block"
                }-${String(index)}`}
                path={`${path}.child_blocks[${String(index)}]`}
              />
            ) : (
              <div
                {...stylex.props(styles.unhandled)}
                data-block-type={discriminator(child) ?? "unknown"}
                data-unhandled-block
                key={`unknown-${String(index)}`}
              >
                {fallbackLabel(child, "Slack block")}
              </div>
            ),
          )
        : null}
    </div>
  );
}

export function ContainerBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ContainerBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      {block.is_collapsible === true ? (
        <details {...stylex.props(styles.container)} open={block.default_collapsed !== true}>
          <summary
            {...stylex.props(
              styles.containerHeader,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            {/* Replaces the browser's <summary> triangle; base.css rotates it
                90° while the host <details> is open. The Builder cannot mount
                container payloads (baseline open questions), so the chevron
                follows the Slack client's collapsible-header affordance. */}
            <span
              {...stylex.props(styles.containerChevron)}
              aria-hidden="true"
              data-container-chevron
            >
              <ChevronRightIcon size={16} />
            </span>
            <ContainerHeaderContents block={block} path={path} />
          </summary>
          <ContainerBody block={block} path={path} />
        </details>
      ) : (
        <div {...stylex.props(styles.container)}>
          <div
            {...stylex.props(
              styles.containerHeader,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            <ContainerHeaderContents block={block} path={path} />
          </div>
          <ContainerBody block={block} path={path} />
        </div>
      )}
    </Frame>
  );
}
