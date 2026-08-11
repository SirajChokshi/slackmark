import { classifyJsonStableNumber } from "../json-stable-number.js";

/** Mermaid pie/xychart decimal tokens (`-?\d+(?:\.\d+)?`). */
const MERMAID_DECIMAL_RE = /^(-?)(\d+)(?:\.(\d+))?$/u;

export function parseJsonStableNumber(token: string): number | undefined {
  const match = MERMAID_DECIMAL_RE.exec(token);
  if (match === null) {
    return undefined;
  }
  const classified = classifyJsonStableNumber(token, match);
  switch (classified.kind) {
    case "finite":
      return classified.value;
    case "non_finite":
    case "unsafe":
      return undefined;
    default: {
      const exhaustive: never = classified;
      return exhaustive;
    }
  }
}
