const DEFAULT_MAX_AST_DEPTH = 256;
const DEFAULT_MAX_AST_NODES = 4_096;
const AST_READS_PER_NODE = 8;

type SafePropertyRead = { readonly ok: true; readonly value: unknown } | { readonly ok: false };

export interface SafeAstVisit {
  readonly node: unknown;
  readonly type: string | undefined;
  readonly value: string | undefined;
  readonly alt: string | undefined;
  readonly url: string | undefined;
  readonly identifier: string | undefined;
  readonly parentType: string | undefined;
  readonly index: number;
  readonly depth: number;
  readonly children: "array" | "none" | "unreadable";
  readonly childCount: number;
}

export type SafeAstWalkControl = "continue" | "skip";

export interface SafeAstWalkResult {
  readonly visited: number;
  readonly work: number;
  readonly limited: boolean;
  readonly limit: "depth" | "nodes" | "work" | undefined;
}

interface VisitFrame {
  readonly kind: "visit";
  readonly node: unknown;
  readonly parentType: string | undefined;
  readonly index: number;
  readonly depth: number;
}

interface LeaveFrame {
  readonly kind: "leave";
  readonly node: object;
}

interface ChildrenFrame {
  readonly kind: "children";
  readonly value: ReadonlyArray<unknown>;
  readonly length: number;
  readonly parentType: string | undefined;
  readonly index: number;
  readonly depth: number;
}

type WalkFrame = VisitFrame | LeaveFrame | ChildrenFrame;

interface ChildArray {
  readonly kind: "array";
  readonly value: ReadonlyArray<unknown>;
  readonly length: number;
}

type ChildRead = ChildArray | { readonly kind: "none" | "unreadable" };

/**
 * Traverse untrusted mdast without invoking an accessor outside a guarded read.
 *
 * Cycle detection is path-local: a shared node in a DAG is visited once per
 * occurrence, while an ancestor reached from its own descendants is skipped.
 */
export function walkSafeAst(
  root: unknown,
  visit: (item: SafeAstVisit) => SafeAstWalkControl | void,
  options: {
    readonly maxDepth?: number;
    readonly maxNodes?: number;
    readonly maxWork?: number;
  } = {},
): SafeAstWalkResult {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_AST_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_AST_NODES;
  const maxWork = options.maxWork ?? defaultMaxWork(maxNodes);
  const ancestors = new WeakSet<object>();
  const pending: WalkFrame[] = [
    { kind: "visit", node: root, parentType: undefined, index: 0, depth: 0 },
  ];
  let visited = 0;
  let work = 0;
  let limit: SafeAstWalkResult["limit"];

  const readProperty = (value: unknown, property: string): SafePropertyRead | undefined => {
    if (work >= maxWork) {
      limit = "work";
      return undefined;
    }
    work += 1;
    return readSafeProperty(value, property);
  };

  while (pending.length > 0) {
    const frame = pending.pop();
    if (frame === undefined) {
      break;
    }
    if (frame.kind === "leave") {
      ancestors.delete(frame.node);
      continue;
    }
    if (frame.kind === "children") {
      if (frame.index >= frame.length) {
        continue;
      }
      if (visited >= maxNodes) {
        limit = "nodes";
        break;
      }
      const child = readProperty(frame.value, String(frame.index));
      if (child === undefined) {
        break;
      }
      pending.push({
        kind: "children",
        value: frame.value,
        length: frame.length,
        parentType: frame.parentType,
        index: frame.index + 1,
        depth: frame.depth,
      });
      if (child.ok) {
        pending.push({
          kind: "visit",
          node: child.value,
          parentType: frame.parentType,
          index: frame.index,
          depth: frame.depth,
        });
      }
      continue;
    }
    if (visited >= maxNodes) {
      limit = "nodes";
      break;
    }

    const objectNode = asObject(frame.node);
    if (objectNode !== undefined && ancestors.has(objectNode)) {
      continue;
    }

    visited += 1;
    const typeRead = readProperty(frame.node, "type");
    const valueRead = readProperty(frame.node, "value");
    const altRead = readProperty(frame.node, "alt");
    const urlRead = readProperty(frame.node, "url");
    const identifierRead = readProperty(frame.node, "identifier");
    const children = readChildren(frame.node, readProperty);
    if (
      typeRead === undefined ||
      valueRead === undefined ||
      altRead === undefined ||
      urlRead === undefined ||
      identifierRead === undefined ||
      children === undefined
    ) {
      break;
    }
    const type = stringValue(typeRead);
    const control = visit({
      node: frame.node,
      type,
      value: stringValue(valueRead),
      alt: stringValue(altRead),
      url: stringValue(urlRead),
      identifier: stringValue(identifierRead),
      parentType: frame.parentType,
      index: frame.index,
      depth: frame.depth,
      children: children.kind,
      childCount: children.kind === "array" ? children.length : 0,
    });
    if (control === "skip" || children.kind !== "array" || children.length === 0) {
      continue;
    }
    if (frame.depth >= maxDepth) {
      limit ??= "depth";
      continue;
    }

    if (objectNode !== undefined) {
      ancestors.add(objectNode);
      pending.push({ kind: "leave", node: objectNode });
    }
    pending.push({
      kind: "children",
      value: children.value,
      length: children.length,
      parentType: type,
      index: 0,
      depth: frame.depth + 1,
    });
  }

  return { visited, work, limited: limit !== undefined, limit };
}

function readSafeProperty(value: unknown, property: string): SafePropertyRead {
  const objectValue = asObject(value);
  if (objectValue === undefined) {
    return { ok: false };
  }
  try {
    return { ok: true, value: Reflect.get(objectValue, property) };
  } catch {
    return { ok: false };
  }
}

function stringValue(read: SafePropertyRead): string | undefined {
  return read.ok && typeof read.value === "string" ? read.value : undefined;
}

export function readSafeString(value: unknown, property: string): string | undefined {
  const read = readSafeProperty(value, property);
  return stringValue(read);
}

function asObject(value: unknown): object | undefined {
  if ((typeof value === "object" && value !== null) || typeof value === "function") {
    return value;
  }
  return undefined;
}

function readChildren(
  value: unknown,
  readProperty: (value: unknown, property: string) => SafePropertyRead | undefined,
): ChildRead | undefined {
  const read = readProperty(value, "children");
  if (read === undefined) {
    return undefined;
  }
  if (!read.ok) {
    return { kind: "unreadable" };
  }
  let isArray: boolean;
  try {
    isArray = Array.isArray(read.value);
  } catch {
    return { kind: "unreadable" };
  }
  if (!isArray) {
    return { kind: "none" };
  }
  const lengthRead = readProperty(read.value, "length");
  if (lengthRead === undefined) {
    return undefined;
  }
  if (
    !lengthRead.ok ||
    typeof lengthRead.value !== "number" ||
    !Number.isSafeInteger(lengthRead.value) ||
    lengthRead.value < 0
  ) {
    return { kind: "unreadable" };
  }
  return {
    kind: "array",
    value: read.value as ReadonlyArray<unknown>,
    length: lengthRead.value,
  };
}

function defaultMaxWork(maxNodes: number): number {
  if (maxNodes <= 0) {
    return 0;
  }
  return Math.min(Number.MAX_SAFE_INTEGER, maxNodes * AST_READS_PER_NODE + AST_READS_PER_NODE);
}
