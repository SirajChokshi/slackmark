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

export function reinterpretNumberedLabels(tree: Root, markdown: string): Root {
  const pending: Array<{ readonly parent: ListParent; readonly expanded: boolean }> = [
    { parent: tree, expanded: false },
  ];
  while (pending.length > 0) {
    const frame = pending.pop();
    if (frame === undefined) {
      break;
    }
    if (frame.expanded) {
      if (frame.parent.type === "root") {
        frame.parent.children = expandChildren(frame.parent.children, frame.parent, markdown);
      } else {
        frame.parent.children = expandChildren(frame.parent.children, frame.parent, markdown);
      }
      continue;
    }
    pending.push({ parent: frame.parent, expanded: true });
    for (const child of frame.parent.children) {
      if (child.type === "list") {
        for (const item of child.children) {
          pending.push({ parent: item, expanded: false });
        }
      } else if (child.type === "blockquote" || child.type === "footnoteDefinition") {
        pending.push({ parent: child, expanded: false });
      }
    }
  }
  return tree;
}

function expandChildren<TChild extends RootContent>(
  children: ReadonlyArray<TChild>,
  parent: ListParent,
  markdown: string,
): Array<TChild | FlowChild> {
  const out: Array<TChild | FlowChild> = [];
  for (const child of children) {
    if (child.type !== "list" || child.ordered !== true) {
      out.push(child);
      continue;
    }
    out.push(...expandOrderedList(child, parent, out.at(-1), markdown));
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
    parent.type === "listItem" &&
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
      (m, index) =>
        index === 0 || m.value === 1 || m.value === (markers[index - 1]?.value ?? 0) + 1,
    )
  ) {
    return true;
  }
  return (
    markers.length >= 2 &&
    first.value >= 1 &&
    markers.every((m, index) => m.value === first.value + index)
  );
}

function readAllMarkers(
  items: ReadonlyArray<ListItem>,
  markdown: string,
): ReadonlyArray<SourceMarker> | undefined {
  const markers: SourceMarker[] = [];
  for (const item of items) {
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
    previous?.type === "paragraph" && isLineAdjacent(previous, firstMarker.start.line)
      ? previous
      : undefined;

  for (const [index, item] of items.entries()) {
    const marker = markers[index];
    if (marker === undefined) {
      continue;
    }
    const [first, ...rest] = item.children;
    const lead = first?.type === "paragraph" ? first : undefined;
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
      appendPhrasing(run.children, {
        type: "text",
        value: "\n",
        position: { start: breakStart, end: marker.start },
      });
      for (const node of phrasing) {
        appendPhrasing(run.children, node);
      }
      if (run.position !== undefined) {
        run.position = { start: run.position.start, end: endPoint };
      }
    } else {
      const children: PhrasingContent[] = [];
      for (const node of phrasing) {
        appendPhrasing(children, node);
      }
      run = { type: "paragraph", children, position: { start: marker.start, end: endPoint } };
      out.push(run);
    }

    const trailing = lead === undefined ? item.children : rest;
    if (trailing.length > 0) {
      out.push(...trailing);
      const lastTrailing = trailing.at(-1);
      run = lastTrailing?.type === "paragraph" ? lastTrailing : undefined;
    }
  }
  return out;
}

function appendPhrasing(target: PhrasingContent[], next: PhrasingContent): void {
  const prev = target.at(-1);
  if (prev?.type === "text" && next.type === "text") {
    target[target.length - 1] = {
      type: "text",
      value: `${prev.value}${next.value}`,
      position:
        prev.position !== undefined && next.position !== undefined
          ? { start: prev.position.start, end: next.position.end }
          : (prev.position ?? next.position),
    };
    return;
  }
  target.push(next);
}

function isLineAdjacent(paragraph: Paragraph, nextStartLine: number): boolean {
  const endLine = paragraph.position?.end.line;
  return endLine !== undefined && endLine + 1 === nextStartLine;
}
