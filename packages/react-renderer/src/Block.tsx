import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { assertNever } from "./assert-never.js";
import {
  AlertBlock,
  CardBlock,
  CarouselBlock,
  ContainerBlock,
  DataTableBlock,
  DataVisualizationBlock,
  PlanBlock,
  TableBlock,
  TaskCardBlock,
} from "./blocks/AdvancedBlocks.js";
import {
  ContextBlock,
  DividerBlock,
  FileBlock,
  HeaderBlock,
  ImageBlock,
  MarkdownBlock,
  RichTextBlock,
  SectionBlock,
  VideoBlock,
} from "./blocks/BasicBlocks.js";
import { ActionsBlock, ContextActionsBlock, InputBlock } from "./blocks/InteractiveBlocks.js";
import { BLOCK_TYPES, type BlockType } from "./constants.js";
import { discriminator, fallbackLabel } from "./runtime.js";
import { joinClassNames, styles } from "./styles.js";
import type { BlockComponentProps, RenderableBlock } from "./types.js";

export type BlockProps = BlockComponentProps<RenderableBlock>;

function isKnownBlockType(value: string | undefined): value is BlockType {
  return value !== undefined && BLOCK_TYPES.includes(value as BlockType);
}

export function Block({ block, className, path = "block" }: BlockProps): ReactElement {
  const runtimeType = discriminator(block as unknown);
  if (!isKnownBlockType(runtimeType)) {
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
