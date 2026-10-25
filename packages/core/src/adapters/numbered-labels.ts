import type {
  BlockContent,
  DefinitionContent,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Text,
} from "mdast";

import { readSafeString } from "./safe-ast.js";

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

export function isFaithfulOrderedList(list: List, markdown: string): boolean {
  if (list.ordered !== true || markdown.length === 0) {
    return true;
  }
  const markers = readAllMarkers(list.children, markdown);
  return markers === undefined || isFaithfulMarkers(list.children, markers);
}

export function normalizeTaskList(list: List, markdown: string): List {
  if (markdown.length === 0 || !Array.isArray(list.children)) {
    return list;
  }
  return {
    ...list,
    children: list.children.map((item) =>
      readSafeString(item, "type") === "listItem" && Array.isArray(item.children)
        ? {
            ...item,
            children: expandDirectChildren(item.children, markdown, item.position?.start.line).map(
              (child) =>
                readSafeString(child, "type") === "list"
                  ? normalizeTaskList(child as List, markdown)
                  : child,
            ),
          }
        : item,
    ),
  };
}

export function expandDirectChildren(
  children: ReadonlyArray<RootContent>,
  markdown: string,
  parentStartLine?: number,
): FlowChild[] {
  if (markdown.length === 0) {
    return [...(children as ReadonlyArray<FlowChild>)];
  }
  const out: FlowChild[] = [];
  for (const [index, child] of children.entries()) {
    if (readSafeString(child, "type") !== "list") {
      out.push(child as FlowChild);
      continue;
    }
    const list = child as List;
    if (list.ordered !== true || !Array.isArray(list.children)) {
      out.push(list);
      continue;
    }
    const opensOnParentMarkerLine =
      index === 0 &&
      parentStartLine !== undefined &&
      list.position?.start.line !== undefined &&
      list.position.start.line === parentStartLine;
    appendExpandedOrderedList(out, list, opensOnParentMarkerLine, markdown);
  }
  return out;
}

function appendExpandedOrderedList(
  out: FlowChild[],
  list: List,
  opensOnParentMarkerLine: boolean,
  markdown: string,
): void {
  const markers = readAllMarkers(list.children, markdown);
  if (markers === undefined) {
    out.push(list);
    return;
  }
  if (!opensOnParentMarkerLine) {
    if (isFaithfulMarkers(list.children, markers)) {
      out.push(list);
    } else {
      appendLabelBlocks(out, list.children, markers);
    }
    return;
  }

  const remainingItems = list.children.slice(1);
  const remainingMarkers = markers.slice(1);
  const firstRemaining = remainingMarkers[0];
  if (firstRemaining?.value === 1 && isFaithfulOrderedSequence(remainingMarkers)) {
    appendLabelBlocks(out, list.children.slice(0, 1), markers.slice(0, 1));
    const firstStart = remainingItems[0]?.position?.start;
    out.push({
      ...list,
      children: remainingItems,
      start: firstRemaining.value,
      position:
        list.position !== undefined && firstStart !== undefined
          ? { start: firstStart, end: list.position.end }
          : list.position,
    });
    return;
  }
  appendLabelBlocks(out, list.children, markers);
}

function isFaithfulMarkers(
  items: ReadonlyArray<ListItem>,
  markers: ReadonlyArray<SourceMarker>,
): boolean {
  const first = markers[0];
  const singleTask =
    items.length === 1 &&
    (items[0]?.checked === true || items[0]?.checked === false) &&
    first !== undefined &&
    first.literalDigits === String(first.value) &&
    first.value >= 1;
  return singleTask || isFaithfulOrderedSequence(markers);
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
    if (readSafeString(item, "type") !== "listItem" || !Array.isArray(item.children)) {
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
  out: FlowChild[],
  items: ReadonlyArray<ListItem>,
  markers: ReadonlyArray<SourceMarker>,
): void {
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

    const previous = out.at(-1);
    const prevPara =
      readSafeString(previous, "type") === "paragraph" &&
      (previous as Paragraph).position?.end?.line === marker.start.line - 1
        ? (previous as Paragraph)
        : undefined;
    if (prevPara !== undefined) {
      const breakStart = prevPara.position?.end ?? marker.start;
      const merged: PhrasingContent[] = [...prevPara.children];
      appendPhrasing(merged, [
        { type: "text", value: "\n", position: { start: breakStart, end: marker.start } },
        ...phrasing,
      ]);
      out[out.length - 1] = {
        type: "paragraph",
        children: merged,
        position:
          prevPara.position !== undefined
            ? { start: prevPara.position.start, end: endPoint }
            : undefined,
      };
    } else {
      const children: PhrasingContent[] = [];
      appendPhrasing(children, phrasing);
      out.push({ type: "paragraph", children, position: { start: marker.start, end: endPoint } });
    }

    const trailing = lead === undefined ? item.children : rest;
    if (trailing.length > 0) {
      out.push(...trailing);
    }
  }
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
