import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { assertNever } from "./assert-never.js";
import { Block } from "./Block.js";
import { BlockKitProvider } from "./context.js";
import { BlockKitInvariantError } from "./errors.js";
import { blockKeys, isRecord } from "./runtime.js";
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

function themeStyles(theme: BlockKitTheme): {
  readonly root: typeof styles.rootDark | typeof styles.rootLight;
  readonly vars: typeof darkTheme | typeof lightTheme;
} {
  switch (theme) {
    case "dark":
      return { root: styles.rootDark, vars: darkTheme };
    case "light":
      return { root: styles.rootLight, vars: lightTheme };
    default:
      return assertNever(theme);
  }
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
  const parsed = parseRenderInput(data);
  const keys = blockKeys(parsed.blocks);
  const themeSx = themeStyles(theme);
  const sx = stylex.props(themeSx.vars, styles.root, themeSx.root);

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
          <Block
            block={block}
            key={keys[index]}
            path={`${parsed.blockListPath}[${String(index)}]`}
          />
        ))}
      </div>
    </BlockKitProvider>
  );
}
