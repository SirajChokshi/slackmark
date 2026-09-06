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
import { BLOCK_TYPES, CONTAINER_CHILD_TYPES } from "./constants.js";
import { ImageElement } from "./elements/Elements.js";
import { ChevronRightIcon } from "./icons.js";
import {
  blockKeys,
  discriminator,
  fallbackLabel,
  imageAccessibleName,
  isRecord,
} from "./runtime.js";
import { joinClassNames, styles } from "./styles.js";
import { RichText } from "./text/RichText.js";
import type { BlockComponentProps, ContainerBlockData, RenderableBlock } from "./types.js";

export type BlockProps = BlockComponentProps<RenderableBlock>;

const BLOCK_TYPE_SET: ReadonlySet<string> = new Set(BLOCK_TYPES);

function isKnownBlock(value: unknown): value is RenderableBlock {
  const type = discriminator(value);
  return type !== undefined && BLOCK_TYPE_SET.has(type);
}

function UnhandledBlock({
  block,
  className,
  framed = true,
}: {
  readonly block: unknown;
  readonly className?: string | undefined;
  readonly framed?: boolean | undefined;
}): ReactElement {
  const sx = stylex.props(framed && styles.block, styles.unhandled);
  const imageName = imageAccessibleName(block);
  return (
    <div
      {...sx}
      aria-label={imageName}
      className={joinClassNames(sx.className, className)}
      data-block-type={discriminator(block) ?? "unknown"}
      data-unhandled-block
      role={imageName === undefined ? "note" : "img"}
    >
      {imageName ?? fallbackLabel(block, "Slack block")}
    </div>
  );
}

export function Block({
  block,
  className,
  path = "block",
}: BlockComponentProps<unknown>): ReactElement {
  if (!isKnownBlock(block)) {
    return <UnhandledBlock block={block} className={className} />;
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

// ContainerBlock lives beside the dispatch (not in AdvancedBlocks) because its
// legal children re-enter Block — anywhere else would be a cycle.

function isContainerChildBlock(
  value: unknown,
): value is ContainerBlockData["child_blocks"][number] {
  const type = discriminator(value);
  return type !== undefined && Object.hasOwn(CONTAINER_CHILD_TYPES, type);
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
      <span {...stylex.props(styles.containerTitleGroup)}>
        {block.rich_text_title === undefined ? (
          block.title === undefined ? null : (
            <span {...stylex.props(styles.containerTitle)}>
              {isRecord(title) && typeof title["text"] === "string"
                ? title["text"]
                : fallbackLabel(title, "container title")}
            </span>
          )
        ) : (
          <RichText block={block.rich_text_title} path={`${path}.rich_text_title`} />
        )}
        {block.subtitle === undefined ? null : (
          <span {...stylex.props(styles.containerSubtitle)}>
            {isRecord(subtitle) && typeof subtitle["text"] === "string"
              ? subtitle["text"]
              : fallbackLabel(subtitle, "container subtitle")}
          </span>
        )}
      </span>
    </>
  );
}

function ContainerBody({
  block,
  path,
  collapsible,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
  readonly collapsible: boolean;
}): ReactElement {
  const children: unknown = block.child_blocks;
  const keys = Array.isArray(children) ? blockKeys(children) : [];
  return (
    <div
      {...stylex.props(styles.containerBody, !collapsible && styles.containerBodyStatic)}
      data-container-body
    >
      {Array.isArray(children)
        ? children.map((child, index) =>
            isContainerChildBlock(child) ? (
              <Block
                block={child}
                key={keys[index]}
                path={`${path}.child_blocks[${String(index)}]`}
              />
            ) : (
              <UnhandledBlock block={child} framed={false} key={keys[index]} />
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
            <ContainerHeaderContents block={block} path={path} />
            {/* Replaces the browser's <summary> triangle at the end of the
                header (Builder: a 15px caret-down while expanded); base.css
                rotates it 90° while the host <details> is open. */}
            <span
              {...stylex.props(styles.containerChevron)}
              aria-hidden="true"
              data-container-chevron
            >
              <ChevronRightIcon size={15} />
            </span>
          </summary>
          <ContainerBody block={block} collapsible path={path} />
        </details>
      ) : (
        <div {...stylex.props(styles.container)}>
          <div
            {...stylex.props(
              styles.containerHeader,
              styles.containerHeaderStatic,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            <ContainerHeaderContents block={block} path={path} />
          </div>
          <ContainerBody block={block} collapsible={false} path={path} />
        </div>
      )}
    </Frame>
  );
}
