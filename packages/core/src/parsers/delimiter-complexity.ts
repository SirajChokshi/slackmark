/**
 * Measurements put the upstream inflection well above ordinary emphasis runs
 * but below this bounded prefix. Longer text-free alternating runs have no
 * practical Markdown meaning and trigger micromark's superlinear resolver.
 */
export const ALTERNATING_DELIMITER_RUN_MAX_CHARS: number = 2_048;

export interface DelimiterComplexityRisk {
  readonly line: number;
  readonly observed: number;
  readonly limit: number;
}

interface Fence {
  readonly marker: "`" | "~";
  readonly length: number;
}

/**
 * Recognize only the measured pathological family: a complete non-code line
 * made solely from alternating `*` and `_` delimiters. Escapes, text, repeated
 * markers, and other punctuation all leave normal Markdown parsing untouched.
 */
export function findDelimiterComplexityRisk(markdown: string): DelimiterComplexityRisk | undefined {
  const lines = markdown.split(/\r\n?|\n/u);
  let activeFence: Fence | undefined;

  for (const [index, line] of lines.entries()) {
    const fence = fenceAtStart(line);
    if (activeFence !== undefined) {
      if (
        fence !== undefined &&
        fence.marker === activeFence.marker &&
        fence.length >= activeFence.length &&
        line.slice(fence.length + leadingSpaces(line)).trim().length === 0
      ) {
        activeFence = undefined;
      }
      continue;
    }
    if (fence !== undefined) {
      activeFence = fence;
      continue;
    }

    const start = leadingSpaces(line);
    if (start > 3 || line[start] === "\t") {
      continue;
    }
    const first = line[start];
    if (first !== "*" && first !== "_") {
      continue;
    }

    let cursor = start;
    let expected: "*" | "_" = first;
    while (line[cursor] === expected) {
      cursor += 1;
      expected = expected === "*" ? "_" : "*";
    }
    const observed = cursor - start;
    if (cursor === line.length && observed > ALTERNATING_DELIMITER_RUN_MAX_CHARS) {
      return {
        line: index + 1,
        observed,
        limit: ALTERNATING_DELIMITER_RUN_MAX_CHARS,
      };
    }
  }

  return undefined;
}

function leadingSpaces(line: string): number {
  let cursor = 0;
  while (line[cursor] === " ") {
    cursor += 1;
  }
  return cursor;
}

function fenceAtStart(line: string): Fence | undefined {
  const start = leadingSpaces(line);
  if (start > 3) {
    return undefined;
  }
  const marker = line[start];
  if (marker !== "`" && marker !== "~") {
    return undefined;
  }
  let cursor = start;
  while (line[cursor] === marker) {
    cursor += 1;
  }
  const length = cursor - start;
  return length >= 3 ? { marker, length } : undefined;
}
