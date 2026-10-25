import type {
  BlockContent,
  Blockquote,
  DefinitionContent,
  FootnoteDefinition,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Text,
} from "mdast";

import { readSafeString } from "./safe-ast.js";

type ListParent = Root | Blockquote | ListItem | FootnoteDefinition;
type FlowChild = BlockContent | DefinitionContent;
type SourcePoint = NonNullable<Root["position"]>["start"];

interface SourceMarker {
  readonly literalDigits: string;
  readonly value: number;
  readonly delimiter: "." | ")";
  readonly start: SourcePoint;
  readonly end: SourcePoint;
}

const ORDERED_MARKER_SLICE_MAX = 16;
const ORDERED_MARKER_RE = /^([ \t]{0,4})(\d{1,9})([.)])/;

export function reinterpretNumberedLabels(
  rootChildren: ReadonlyArray<RootContent>,
  markdown: string,
): ReadonlyArray<RootContent> {
  if (markdown.length === 0) {
    return rootChildren;
  }
  const root: Root = { type: "root", children: [...rootChildren] };
  const pending: Array<{ readonly parent: ListParent; readonly expanded: boolean }> = [
    { parent: root, expanded: false },
  ];
  while (pending.length > 0) {
    const frame = pending.pop();
    if (frame === undefined) {
      break;
    }
    if (frame.expanded) {
      if (readSafeString(frame.parent, "type") === "root") {
        const parent = frame.parent as Root;
        parent.children = expandChildren(parent.children, parent, markdown);
      } else {
        const parent = frame.parent as Exclude<ListParent, Root>;
        parent.children = expandChildren(parent.children, parent, markdown);
      }
      continue;
    }
    const children = readSafeArray(frame.parent);
    if (children === undefined) {
      continue;
    }
    pending.push({ parent: frame.parent, expanded: true });
    for (const child of children) {
      const childType = readSafeString(child, "type");
      if (childType === "list") {
        for (const item of readSafeArray(child) ?? []) {
          if (readSafeString(item, "type") === "listItem" && readSafeArray(item) !== undefined) {
            pending.push({ parent: item as ListItem, expanded: false });
          }
        }
      } else if (
        (childType === "blockquote" || childType === "footnoteDefinition") &&
        readSafeArray(child) !== undefined
      ) {
        pending.push({ parent: child as Blockquote | FootnoteDefinition, expanded: false });
      }
    }
  }
  return root.children;
}

function readSafeArray(node: unknown): ReadonlyArray<unknown> | undefined {
  if (typeof node !== "object" || node === null) {
    return undefined;
  }
  try {
    const value = Reflect.get(node, "children");
    return Array.isArray(value) ? (value as ReadonlyArray<unknown>) : undefined;
  } catch {
    return undefined;
  }
}

function expandChildren<TChild extends RootContent>(
  children: ReadonlyArray<TChild>,
  parent: ListParent,
  markdown: string,
): Array<TChild | FlowChild> {
  const out: Array<TChild | FlowChild> = [];
  for (const child of children) {
    if (readSafeString(child, "type") !== "list") {
      out.push(child);
      continue;
    }
    const list = child as List;
    if (list.ordered !== true || readSafeArray(list) === undefined) {
      out.push(child);
      continue;
    }
    out.push(...expandOrderedList(list, parent, out.at(-1), markdown));
  }
  return out;
}

function expandOrderedList(
  list: List,
  parent: ListParent,
  previous: RootContent | undefined,
  markdown: string,
): FlowChild[] {
  const markers = readAllMarkers(list.children, markdown);
  if (markers === undefined) {
    return [list];
  }

  const opensOnParentMarkerLine =
    readSafeString(parent, "type") === "listItem" &&
    parent.children[0] === list &&
    list.position?.start.line !== undefined &&
    list.position.start.line === parent.position?.start.line;

  if (!opensOnParentMarkerLine) {
    const first = markers[0];
    const singleTask =
      list.children.length === 1 &&
      (list.children[0]?.checked === true || list.children[0]?.checked === false) &&
      first !== undefined &&
      first.literalDigits === String(first.value) &&
      first.value >= 1;
    if (isFaithfulOrderedSequence(markers) || singleTask) {
      return [list];
    }
    return appendLabelBlocks(previous, list.children, markers);
  }

  const remainingItems = list.children.slice(1);
  const remainingMarkers = markers.slice(1);
  const firstRemaining = remainingMarkers[0];
  if (firstRemaining?.value === 1 && isFaithfulOrderedSequence(remainingMarkers)) {
    const peeled = appendLabelBlocks(previous, list.children.slice(0, 1), markers.slice(0, 1));
    list.children = remainingItems;
    list.start = firstRemaining.value;
    const firstRemainingStart = remainingItems[0]?.position?.start;
    if (list.position !== undefined && firstRemainingStart !== undefined) {
      list.position = { start: firstRemainingStart, end: list.position.end };
    }
    return [...peeled, list];
  }
  return appendLabelBlocks(previous, list.children, markers);
}

function isFaithfulOrderedSequence(markers: ReadonlyArray<SourceMarker>): boolean {
  const first = markers[0];
  if (first === undefined || !markers.every((m) => m.literalDigits === String(m.value))) {
    return false;
  }
  if (
    first.value === 1 &&
    markers.every(
      (m, i) => i === 0 || m.value === 1 || m.value === (markers[i - 1]?.value ?? 0) + 1,
    )
  ) {
    return true;
  }
  return (
    markers.length >= 2 && first.value >= 1 && markers.every((m, i) => m.value === first.value + i)
  );
}

function readAllMarkers(
  items: ReadonlyArray<ListItem>,
  markdown: string,
): ReadonlyArray<SourceMarker> | undefined {
  const markers: SourceMarker[] = [];
  for (const item of items) {
    if (readSafeString(item, "type") !== "listItem" || readSafeArray(item) === undefined) {
      return undefined;
    }
    const at = item.position?.start;
    if (at?.offset === undefined || at.offset < 0 || at.offset >= markdown.length) {
      return undefined;
    }
    const match = ORDERED_MARKER_RE.exec(
      markdown.slice(at.offset, at.offset + ORDERED_MARKER_SLICE_MAX),
    );
    const leadingWs = match?.[1];
    const literalDigits = match?.[2];
    const delimiter = match?.[3];
    if (
      leadingWs === undefined ||
      literalDigits === undefined ||
      (delimiter !== "." && delimiter !== ")")
    ) {
      return undefined;
    }
    const startShift = leadingWs.length;
    const endShift = startShift + literalDigits.length + 1;
    markers.push({
      literalDigits,
      value: Number.parseInt(literalDigits, 10),
      delimiter,
      start: { line: at.line, column: at.column + startShift, offset: at.offset + startShift },
      end: { line: at.line, column: at.column + endShift, offset: at.offset + endShift },
    });
  }
  return markers;
}

function appendLabelBlocks(
  previous: RootContent | undefined,
  items: ReadonlyArray<ListItem>,
  markers: ReadonlyArray<SourceMarker>,
): FlowChild[] {
  const out: FlowChild[] = [];
  const firstMarker = markers[0];
  if (firstMarker === undefined) {
    return out;
  }
  // CommonMark lets `1.` interrupt a paragraph without a blank line. When the
  // list turns out to be labels, those lines belong to the interrupted paragraph.
  let run: Paragraph | undefined =
    readSafeString(previous, "type") === "paragraph" &&
    isLineAdjacent(previous as Paragraph, firstMarker.start.line)
      ? (previous as Paragraph)
      : undefined;

  for (const [index, item] of items.entries()) {
    const marker = markers[index];
    if (marker === undefined) {
      continue;
    }
    const [first, ...rest] = item.children;
    const lead = readSafeString(first, "type") === "paragraph" ? (first as Paragraph) : undefined;
    const endPoint = lead?.position?.end ?? marker.end;
    const checkbox = item.checked === true ? " [x]" : item.checked === false ? " [ ]" : "";
    const markerText: Text = {
      type: "text",
      value: `${marker.literalDigits}${marker.delimiter}${checkbox}${lead === undefined ? "" : " "}`,
      position: { start: marker.start, end: lead?.position?.start ?? marker.end },
    };
    const phrasing: PhrasingContent[] = [markerText, ...(lead?.children ?? [])];

    if (run !== undefined && isLineAdjacent(run, marker.start.line)) {
      const breakStart = run.position?.end ?? marker.start;
      appendPhrasing(run.children, [
        { type: "text", value: "\n", position: { start: breakStart, end: marker.start } },
        ...phrasing,
      ]);
      if (run.position !== undefined) {
        run.position = { start: run.position.start, end: endPoint };
      }
    } else {
      const children: PhrasingContent[] = [];
      appendPhrasing(children, phrasing);
      run = { type: "paragraph", children, position: { start: marker.start, end: endPoint } };
      out.push(run);
    }

    const trailing = lead === undefined ? item.children : rest;
    if (trailing.length > 0) {
      out.push(...trailing);
      const last = trailing.at(-1);
      run = readSafeString(last, "type") === "paragraph" ? (last as Paragraph) : undefined;
    }
  }
  return out;
}

function appendPhrasing(target: PhrasingContent[], nodes: ReadonlyArray<PhrasingContent>): void {
  for (const next of nodes) {
    const prev = target.at(-1);
    if (prev?.type === "text" && next.type === "text") {
      const position =
        prev.position !== undefined && next.position !== undefined
          ? { start: prev.position.start, end: next.position.end }
          : (prev.position ?? next.position);
      target[target.length - 1] = { type: "text", value: `${prev.value}${next.value}`, position };
    } else {
      target.push(next);
    }
  }
}

function isLineAdjacent(paragraph: Paragraph, nextStartLine: number): boolean {
  const endLine = paragraph.position?.end?.line;
  return endLine !== undefined && endLine + 1 === nextStartLine;
}
