import type { Block as ConverterBlock } from "slackmark";
import type { BlockKitPayload, RenderableBlock } from "../src/index.js";

/**
 * Compile-time regression test: every block slackmark can emit must satisfy
 * the renderer's typed surface, not just the lenient `unknown[]` input.
 * `BlockKitInput` accepts any array, so it proves nothing here.
 */
export function acceptConverterOutput(blocks: readonly ConverterBlock[]): BlockKitPayload {
  const renderable: readonly RenderableBlock[] = blocks;
  return { blocks: renderable };
}
