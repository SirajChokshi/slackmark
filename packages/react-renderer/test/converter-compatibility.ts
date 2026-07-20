import type { Block as ConverterBlock } from "gfm-to-slack";
import type { BlockKitInput } from "../src/index.js";

export function acceptConverterOutput(blocks: readonly ConverterBlock[]): BlockKitInput {
  return { blocks };
}
