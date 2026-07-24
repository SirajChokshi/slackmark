import { convert, validateBlocks } from "../../dist/index.js";

export async function runConformance() {
  const result = await convert("# Portable\n\n- [x] built artifact");
  validateBlocks(result.blocks);
  if (!result.text.includes("Portable") || !result.text.includes("built artifact")) {
    throw new Error(`Unexpected text fallback: ${JSON.stringify(result.text)}`);
  }
  if (result.receipts.length !== 0) {
    throw new Error("Portable conversion unexpectedly produced receipts");
  }
  return {
    blocks: result.blocks.length,
    degradations: result.degradations.length,
    text: result.text,
  };
}
