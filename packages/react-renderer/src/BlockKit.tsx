import * as stylex from "@stylexjs/stylex";
import { useMemo, type ReactElement } from "react";
import { Block } from "./Block.js";
import { BlockKitProvider } from "./context.js";
import { joinClassNames, styles } from "./styles.js";
import { darkTheme, lightTheme } from "./tokens.stylex.js";
import type {
  BlockKitAction,
  BlockKitInput,
  BlockKitResolvers,
  BlockKitSurface,
  BlockKitTheme,
} from "./types.js";
import { blocksOf, parseBlockKitData } from "./validation.js";

export interface BlockKitProps {
  readonly "aria-label"?: string | undefined;
  readonly className?: string | undefined;
  readonly data: BlockKitInput;
  readonly onAction?: ((action: BlockKitAction) => void) | undefined;
  readonly resolvers?: BlockKitResolvers | undefined;
  readonly surface?: BlockKitSurface | undefined;
  readonly theme?: BlockKitTheme | undefined;
}

export function BlockKit({
  "aria-label": ariaLabel = "Slack Block Kit preview",
  className,
  data,
  onAction,
  resolvers,
  surface = "message",
  theme = "light",
}: BlockKitProps): ReactElement {
  const parsed = useMemo(() => parseBlockKitData(data, surface), [data, surface]);
  const blocks = blocksOf(parsed);
  const blockListPath = Array.isArray(parsed) ? "data" : "data.blocks";
  const sx = stylex.props(theme === "dark" ? darkTheme : lightTheme, styles.root);

  return (
    <BlockKitProvider onAction={onAction} resolvers={resolvers} surface={surface}>
      <div
        {...sx}
        aria-label={ariaLabel}
        className={joinClassNames(sx.className, className)}
        data-block-kit-root
        data-surface={surface}
        data-theme={theme}
        role="article"
      >
        {blocks.map((block, index) => (
          <Block
            block={block}
            key={`${block.type}-${block.block_id ?? String(index)}`}
            path={`${blockListPath}[${String(index)}]`}
          />
        ))}
      </div>
    </BlockKitProvider>
  );
}
