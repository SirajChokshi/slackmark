import * as stylex from "@stylexjs/stylex";
import { useMemo, type ReactElement } from "react";
import { RuntimeBlock } from "./Block.js";
import { BlockKitProvider } from "./context.js";
import { BlockKitInvariantError } from "./errors.js";
import { blockIdentifier, discriminator, isRecord } from "./runtime.js";
import { joinClassNames, styles } from "./styles.js";
import { darkTheme, lightTheme } from "./tokens.stylex.js";
import type {
  BlockKitAction,
  BlockKitInput,
  BlockKitResolvers,
  BlockKitSurface,
  BlockKitTheme,
} from "./types.js";

interface RenderInput {
  readonly blockListPath: string;
  readonly blocks: readonly unknown[];
}

function parseRenderInput(input: BlockKitInput): RenderInput {
  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input) as unknown;
    } catch {
      throw new BlockKitInvariantError("data: expected valid JSON", {
        code: "invalid_json",
        path: "data",
      });
    }
  }
  if (Array.isArray(value)) {
    return { blockListPath: "data", blocks: value };
  }
  if (isRecord(value) && Array.isArray(value["blocks"])) {
    return { blockListPath: "data.blocks", blocks: value["blocks"] };
  }
  return { blockListPath: "data", blocks: [value] };
}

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
  const parsed = useMemo(() => parseRenderInput(data), [data]);
  const sx = stylex.props(
    theme === "dark" ? darkTheme : lightTheme,
    styles.root,
    theme === "dark" ? styles.rootDark : styles.rootLight,
  );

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
        {parsed.blocks.map((block, index) => (
          <RuntimeBlock
            block={block}
            key={`${discriminator(block) ?? "unknown"}-${
              blockIdentifier(block) ?? "block"
            }-${String(index)}`}
            path={`${parsed.blockListPath}[${String(index)}]`}
          />
        ))}
      </div>
    </BlockKitProvider>
  );
}
