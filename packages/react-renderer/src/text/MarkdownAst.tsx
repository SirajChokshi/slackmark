import * as stylex from "@stylexjs/stylex";
import type {
  Definition,
  Image,
  ImageReference,
  Link,
  LinkReference,
  List,
  ListItem,
  Node,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  TableCell,
  TableRow,
  Text,
} from "mdast";
import { decodeString } from "micromark-util-decode-string";
import { Fragment } from "react";
import type { ReactElement, ReactNode } from "react";

import { assertNever } from "../assert-never.js";
import { safeHref } from "../safe-url.js";
import { styles } from "../styles.js";
import { MrkdwnTokenView, tokenizeSlackText } from "./Mrkdwn.js";

const LINE_ENDING_RE = /\r\n?|\n/g;
const EMPTY_INDEXES: ReadonlySet<number> = new Set<number>();

interface MarkdownRenderContext {
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly source: string;
}

function nodeKey(node: Node, index: number): string {
  return `${node.type}-${String(node.position?.start.offset ?? index)}`;
}

function headingStyle(level: number): stylex.StyleXStyles {
  if (level <= 1) {
    return styles.heading1;
  }
  if (level === 2) {
    return styles.heading2;
  }
  if (level === 3) {
    return styles.heading3;
  }
  return styles.heading4;
}

function sourceForNode(node: Node, context: MarkdownRenderContext): string | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? undefined : context.source.slice(start, end);
}

function isAsciiPunctuation(character: string): boolean {
  const code = character.charCodeAt(0);
  return (
    (code >= 33 && code <= 47) ||
    (code >= 58 && code <= 64) ||
    (code >= 91 && code <= 96) ||
    (code >= 123 && code <= 126)
  );
}

function decodeSourceString(value: string): string {
  return decodeString(value).replace(LINE_ENDING_RE, "\n");
}

function escapedPunctuationIndexes(
  node: Text,
  context: MarkdownRenderContext,
): ReadonlySet<number> {
  const raw = sourceForNode(node, context);
  if (raw === undefined || raw === node.value || !raw.includes("\\")) {
    return EMPTY_INDEXES;
  }

  const protectedIndexes = new Set<number>();
  let decoded = "";
  let rawCursor = 0;
  let index = 0;
  while (index < raw.length) {
    if (raw[index] !== "\\") {
      index += 1;
      continue;
    }
    const runStart = index;
    while (raw[index] === "\\") {
      index += 1;
    }
    const escaped = raw[index];
    if ((index - runStart) % 2 === 0 || escaped === undefined || !isAsciiPunctuation(escaped)) {
      continue;
    }

    const segmentEnd = index + 1;
    const segment = decodeSourceString(raw.slice(rawCursor, segmentEnd));
    protectedIndexes.add(decoded.length + segment.length - 1);
    decoded += segment;
    rawCursor = segmentEnd;
    index = segmentEnd;
  }
  decoded += decodeSourceString(raw.slice(rawCursor));
  return decoded === node.value ? protectedIndexes : EMPTY_INDEXES;
}

function collectDefinitions(root: Root): ReadonlyMap<string, Definition> {
  const definitions = new Map<string, Definition>();
  const pending: RootContent[] = [...root.children];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === undefined) {
      continue;
    }
    if (node.type === "definition") {
      definitions.set(node.identifier, node);
    }
    if ("children" in node) {
      for (const child of node.children) {
        pending.push(child);
      }
    }
  }
  return definitions;
}

function isBackslashEscaped(value: string, index: number): boolean {
  let count = 0;
  for (let cursor = index - 1; cursor >= 0 && value[cursor] === "\\"; cursor -= 1) {
    count += 1;
  }
  return count % 2 === 1;
}

function isEscapedLinkAutolink(
  nodes: ReadonlyArray<PhrasingContent>,
  index: number,
  context: MarkdownRenderContext,
): boolean {
  const node = nodes[index];
  const previous = nodes[index - 1];
  const next = nodes[index + 1];
  if (
    node?.type !== "link" ||
    previous?.type !== "text" ||
    next?.type !== "text" ||
    !previous.value.endsWith("](") ||
    !next.value.startsWith(")")
  ) {
    return false;
  }

  const raw = sourceForNode(previous, context);
  if (raw === undefined || !raw.endsWith("](")) {
    return false;
  }
  let opener = raw.lastIndexOf("[", raw.length - 2);
  while (opener >= 0) {
    if (isBackslashEscaped(raw, opener)) {
      return true;
    }
    opener = raw.lastIndexOf("[", opener - 1);
  }
  return false;
}

function renderText(node: Text, context: MarkdownRenderContext): ReactNode {
  return tokenizeSlackText(node.value, escapedPunctuationIndexes(node, context)).map(
    (token, index) => <MrkdwnTokenView key={`${token.kind}-${String(index)}`} token={token} />,
  );
}

function renderLink(
  node: Link | LinkReference,
  context: MarkdownRenderContext,
  suppress: boolean,
): ReactNode {
  const href =
    node.type === "link" ? node.url : (context.definitions.get(node.identifier)?.url ?? "");
  const content = renderPhrasing(node.children, context);
  const safe = suppress ? undefined : safeHref(href);
  return safe === undefined ? (
    content
  ) : (
    <a {...stylex.props(styles.link)} href={safe} rel="noreferrer">
      {content}
    </a>
  );
}

function renderImage(node: Image | ImageReference, context: MarkdownRenderContext): ReactNode {
  const href = node.type === "image" ? node.url : context.definitions.get(node.identifier)?.url;
  const safe = safeHref(href);
  const label = node.alt ?? "";
  return safe === undefined ? (
    <>!{label}</>
  ) : (
    <>
      !
      <a {...stylex.props(styles.link)} href={safe} rel="noreferrer">
        {label}
      </a>
    </>
  );
}

function renderPhrasingNode(
  node: PhrasingContent,
  context: MarkdownRenderContext,
  suppressLink: boolean,
): ReactNode {
  switch (node.type) {
    case "break":
      return <br />;
    case "delete":
      return <s {...stylex.props(styles.strike)}>{renderPhrasing(node.children, context)}</s>;
    case "emphasis":
      return <em {...stylex.props(styles.italic)}>{renderPhrasing(node.children, context)}</em>;
    case "footnoteReference":
      return <sup>{`[^${node.label ?? node.identifier}]`}</sup>;
    case "html":
      return node.value;
    case "image":
    case "imageReference":
      return renderImage(node, context);
    case "inlineCode":
      return <code {...stylex.props(styles.inlineCode)}>{node.value}</code>;
    case "link":
    case "linkReference":
      return renderLink(node, context, suppressLink);
    case "strong":
      return (
        <strong {...stylex.props(styles.bold)}>{renderPhrasing(node.children, context)}</strong>
      );
    case "text":
      return renderText(node, context);
  }
  return assertNever(node);
}

function renderPhrasing(
  nodes: ReadonlyArray<PhrasingContent>,
  context: MarkdownRenderContext,
): ReactNode {
  return nodes.map((node, index) => (
    <Fragment key={nodeKey(node, index)}>
      {renderPhrasingNode(node, context, isEscapedLinkAutolink(nodes, index, context))}
    </Fragment>
  ));
}

function phrasingView(
  nodes: ReadonlyArray<PhrasingContent>,
  context: MarkdownRenderContext,
  inline = false,
): ReactElement {
  const props = stylex.props(styles.text);
  const content = renderPhrasing(nodes, context);
  return inline ? <span {...props}>{content}</span> : <div {...props}>{content}</div>;
}

function renderListItem(
  node: ListItem,
  context: MarkdownRenderContext,
  ordered: boolean,
): ReactElement {
  const task = !ordered && node.checked !== null && node.checked !== undefined;
  const itemStyle = ordered
    ? styles.listItemOrdered
    : task
      ? styles.listItemTask
      : [styles.listItemBullet, styles.listBullet];
  return (
    <li {...stylex.props(itemStyle)}>
      {task ? (
        <span {...stylex.props(styles.listTaskCheckbox)}>
          <input checked={node.checked === true} disabled readOnly type="checkbox" />
        </span>
      ) : null}
      {node.children.map((child, index) => (
        <Fragment key={nodeKey(child, index)}>
          {child.type === "paragraph"
            ? phrasingView(child.children, context, true)
            : renderRootNode(child, context)}
        </Fragment>
      ))}
    </li>
  );
}

function renderList(node: List, context: MarkdownRenderContext): ReactElement {
  const ordered = node.ordered === true;
  const items = node.children.map((item, index) => (
    <Fragment key={nodeKey(item, index)}>{renderListItem(item, context, ordered)}</Fragment>
  ));
  return ordered ? (
    <ol
      {...stylex.props(styles.list, styles.listOrdered)}
      start={node.start === null ? undefined : node.start}
    >
      {items}
    </ol>
  ) : (
    <ul {...stylex.props(styles.list)}>{items}</ul>
  );
}

function renderTableCell(
  node: TableCell,
  context: MarkdownRenderContext,
  header: boolean,
  index: number,
): ReactElement {
  const props = stylex.props(
    styles.tableCell,
    header && styles.tableHeader,
    index === 0 && styles.tableCellFirstColumn,
  );
  const content = phrasingView(node.children, context);
  return header ? (
    <th {...props} scope="col">
      {content}
    </th>
  ) : (
    <td {...props}>{content}</td>
  );
}

function renderTableRow(
  node: TableRow,
  context: MarkdownRenderContext,
  header: boolean,
): ReactElement {
  return (
    <tr>
      {node.children.map((cell, index) => (
        <Fragment key={nodeKey(cell, index)}>
          {renderTableCell(cell, context, header, index)}
        </Fragment>
      ))}
    </tr>
  );
}

function renderTable(node: Table, context: MarkdownRenderContext): ReactElement {
  const [header, ...rows] = node.children;
  return (
    <div {...stylex.props(styles.tableScroller)}>
      <table {...stylex.props(styles.table)}>
        {header === undefined ? null : <thead>{renderTableRow(header, context, true)}</thead>}
        <tbody>
          {rows.map((row, index) => (
            <Fragment key={nodeKey(row, index)}>{renderTableRow(row, context, false)}</Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderRootNode(node: RootContent, context: MarkdownRenderContext): ReactNode {
  switch (node.type) {
    case "blockquote":
      return (
        <blockquote {...stylex.props(styles.quote)}>
          {node.children.map((child, index) => (
            <Fragment key={nodeKey(child, index)}>{renderRootNode(child, context)}</Fragment>
          ))}
        </blockquote>
      );
    case "break":
    case "delete":
    case "emphasis":
    case "footnoteReference":
    case "image":
    case "imageReference":
    case "inlineCode":
    case "link":
    case "linkReference":
    case "strong":
    case "text":
      return phrasingView([node], context, node.type !== "break");
    case "code":
      return (
        <pre {...stylex.props(styles.pre)} data-language={node.lang ?? undefined}>
          {node.value}
        </pre>
      );
    case "definition":
      return null;
    case "footnoteDefinition":
      return (
        <div {...stylex.props(styles.text)}>
          <sup>{`[^${node.label ?? node.identifier}]:`}</sup>
          {node.children.map((child, index) => (
            <Fragment key={nodeKey(child, index)}>
              {child.type === "paragraph"
                ? renderPhrasing(child.children, context)
                : renderRootNode(child, context)}
            </Fragment>
          ))}
        </div>
      );
    case "heading":
      return (
        <div {...stylex.props(styles.heading, headingStyle(node.depth))}>
          {phrasingView(node.children, context)}
        </div>
      );
    case "html":
    case "yaml":
      return <div {...stylex.props(styles.text)}>{node.value}</div>;
    case "list":
      return renderList(node, context);
    case "listItem":
      return renderListItem(node, context, false);
    case "paragraph":
      return phrasingView(node.children, context);
    case "table":
      return renderTable(node, context);
    case "tableCell":
      return renderTableCell(node, context, false, 0);
    case "tableRow":
      return (
        <table {...stylex.props(styles.table)}>
          <tbody>{renderTableRow(node, context, false)}</tbody>
        </table>
      );
    case "thematicBreak":
      return <hr {...stylex.props(styles.divider)} />;
  }
  return assertNever(node);
}

export interface MarkdownDocumentViewProps {
  readonly root: Root;
  readonly source: string;
}

export function MarkdownDocumentView({ root, source }: MarkdownDocumentViewProps): ReactElement {
  const context: MarkdownRenderContext = {
    definitions: collectDefinitions(root),
    source,
  };
  return (
    <>
      {root.children.map((node, index) => (
        <Fragment key={nodeKey(node, index)}>{renderRootNode(node, context)}</Fragment>
      ))}
    </>
  );
}
