import type { Block as ConverterBlock } from "slackmark";
import type { BlockKitInput } from "../src/index.js";

export function acceptConverterOutput(blocks: readonly ConverterBlock[]): BlockKitInput {
  return { blocks };
}
