const DEFAULT_MAX_AST_DEPTH = 256;
const DEFAULT_MAX_AST_NODES = 4_096;

export type SafePropertyRead =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false };

export interface SafeAstVisit {
  readonly node: unknown;
  readonly type: string | undefined;
  readonly value: string | undefined;
  readonly alt: string | undefined;
  readonly parentType: string | undefined;
  readonly index: number;
  readonly depth: number;
  readonly children: "array" | "none" | "unreadable";
  readonly childCount: number;
}

export type SafeAstWalkControl = "continue" | "skip";

export interface SafeAstWalkResult {
  readonly visited: number;
  readonly limited: boolean;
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

type WalkFrame = VisitFrame | LeaveFrame;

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
  } = {},
): SafeAstWalkResult {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_AST_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_AST_NODES;
  const ancestors = new WeakSet<object>();
  const pending: WalkFrame[] = [
    { kind: "visit", node: root, parentType: undefined, index: 0, depth: 0 },
  ];
  let visited = 0;
  let limited = false;

  while (pending.length > 0) {
    const frame = pending.pop();
    if (frame === undefined) {
      break;
    }
    if (frame.kind === "leave") {
      ancestors.delete(frame.node);
      continue;
    }
    if (visited >= maxNodes) {
      limited = true;
      break;
    }

    const objectNode = asObject(frame.node);
    if (objectNode !== undefined && ancestors.has(objectNode)) {
      continue;
    }

    visited += 1;
    const type = readSafeString(frame.node, "type");
    const children = readChildren(frame.node);
    const control = visit({
      node: frame.node,
      type,
      value: readSafeString(frame.node, "value"),
      alt: readSafeString(frame.node, "alt"),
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
      limited = true;
      continue;
    }

    if (objectNode !== undefined) {
      ancestors.add(objectNode);
      pending.push({ kind: "leave", node: objectNode });
    }
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = readSafeArrayItem(children.value, index);
      if (child.ok) {
        pending.push({
          kind: "visit",
          node: child.value,
          parentType: type,
          index,
          depth: frame.depth + 1,
        });
      }
    }
  }

  return { visited, limited };
}

export function readSafeProperty(value: unknown, property: string): SafePropertyRead {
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

export function readSafeString(value: unknown, property: string): string | undefined {
  const read = readSafeProperty(value, property);
  return read.ok && typeof read.value === "string" ? read.value : undefined;
}

function asObject(value: unknown): object | undefined {
  if ((typeof value === "object" && value !== null) || typeof value === "function") {
    return value;
  }
  return undefined;
}

function readChildren(value: unknown): ChildRead {
  const read = readSafeProperty(value, "children");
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
  const lengthRead = readSafeProperty(read.value, "length");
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

function readSafeArrayItem(value: ReadonlyArray<unknown>, index: number): SafePropertyRead {
  return readSafeProperty(value, String(index));
}
