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
import { Fragment } from "react";
import type { ReactElement, ReactNode } from "react";

import { assertNever } from "../assert-never.js";
import { MARKDOWN_STRUCTURE_DEPTH_MAX } from "../constants.js";
import { CheckIcon } from "../icons.js";
import { safeHref, visibleLinkText } from "../safe-url.js";
import { styles } from "../styles.js";
import { CodePanel } from "./CodePanel.js";
import { sourceForNode, sourceProtectionForText } from "./markdown-source-protection.js";
import { MrkdwnTokenView, tokenizeSlackText } from "./Mrkdwn.js";

interface MarkdownRenderContext {
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly source: string;
}

const SLACK_AUTOLINK_PROTOCOL_RE = /^(?:https?:|mailto:)/i;
const TASK_LABEL_WHITESPACE_RE = /\s+/g;

type TextTraversal = (node: RootContent) => boolean;

const PROJECTED_BLOCK_SEPARATOR = Symbol("projected block separator");
const traverseAllTextChildren: TextTraversal = () => true;
const separateNoTextChildren: TextTraversal = () => false;
const separateTaskBlockChildren: TextTraversal = (node) =>
  node.type === "blockquote" ||
  node.type === "footnoteDefinition" ||
  node.type === "listItem" ||
  node.type === "table" ||
  node.type === "tableRow";
const traverseTaskTextChildren: TextTraversal = (node) => node.type !== "list";

function nodeKey(node: Node, index: number): string {
  return `${node.type}-${String(node.position?.start.offset ?? index)}`;
}

function renderDepthFallback(node: RootContent, context: MarkdownRenderContext): ReactElement {
  return (
    <span data-markdown-depth-fallback="true">
      {sourceForNode(node, context.source) ?? fallbackText(node)}
    </span>
  );
}

function projectText(
  node: RootContent,
  traverseChildren: TextTraversal,
  separateChildren: TextTraversal,
): string {
  const parts: string[] = [];
  const pending: Array<RootContent | typeof PROJECTED_BLOCK_SEPARATOR> = [node];
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === undefined) {
      continue;
    }
    if (current === PROJECTED_BLOCK_SEPARATOR) {
      parts.push(" ");
      continue;
    }
    switch (current.type) {
      case "break":
        parts.push("\n");
        break;
      case "code":
      case "html":
      case "inlineCode":
      case "text":
      case "yaml":
        parts.push(current.value);
        break;
      case "footnoteReference":
        parts.push(`[^${current.label ?? current.identifier}]`);
        break;
      case "image":
      case "imageReference":
        parts.push(current.alt ?? "");
        break;
      case "thematicBreak":
        parts.push("---");
        break;
      case "blockquote":
      case "definition":
      case "delete":
      case "emphasis":
      case "footnoteDefinition":
      case "heading":
      case "link":
      case "linkReference":
      case "list":
      case "listItem":
      case "paragraph":
      case "strong":
      case "table":
      case "tableCell":
      case "tableRow":
        break;
      default:
        return assertNever(current);
    }
    if ("children" in current && traverseChildren(current)) {
      for (let index = current.children.length - 1; index >= 0; index -= 1) {
        const child = current.children[index];
        if (child !== undefined) {
          pending.push(child);
          if (index > 0 && separateChildren(current)) {
            pending.push(PROJECTED_BLOCK_SEPARATOR);
          }
        }
      }
    }
  }
  return parts.join("");
}

function fallbackText(node: RootContent): string {
  return projectText(node, traverseAllTextChildren, separateNoTextChildren);
}

function taskAccessibleName(node: ListItem): string {
  const parts: string[] = [];
  for (const child of node.children) {
    if (child.type === "list") {
      continue;
    }
    const part = projectText(child, traverseTaskTextChildren, separateTaskBlockChildren)
      .replace(TASK_LABEL_WHITESPACE_RE, " ")
      .trim();
    if (part !== "") {
      parts.push(part);
    }
  }
  if (parts.length > 0) {
    return parts.join(" ");
  }
  return node.checked === true ? "Completed task" : "Incomplete task";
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

function matchingLinkLabelOpener(value: string, closeIndex: number): number | undefined {
  let depth = 0;
  for (let index = closeIndex; index >= 0; index -= 1) {
    const character = value[index];
    if (character === "]") {
      depth += 1;
    } else if (character === "[") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return undefined;
}

function isSourceProtected(protection: Uint32Array, index: number): boolean {
  return protection.length > index + 1 && protection[index + 1] !== protection[index];
}

function isProtectedLinkAutolink(
  nodes: ReadonlyArray<PhrasingContent>,
  index: number,
  context: MarkdownRenderContext,
): boolean {
  const node = nodes[index];
  const previous = nodes[index - 1];
  const next = nodes[index + 1];
  if (node?.type !== "link" || previous?.type !== "text" || !previous.value.endsWith("](")) {
    return false;
  }
  // Inside `<…>`, GFM can absorb the Markdown `)>` into the destination
  // autolink, so that raw suffix is the same closer shape as a following node.
  const raw = sourceForNode(node, context.source);
  if (!(next?.type === "text" && next.value.startsWith(")")) && !raw?.endsWith(")>")) {
    return false;
  }

  const protection = sourceProtectionForText(previous, context.source);
  const closeIndex = previous.value.length - 2;
  const opener = matchingLinkLabelOpener(previous.value, closeIndex);
  return (
    opener !== undefined &&
    isSourceProtected(protection, opener) &&
    !isSourceProtected(protection, closeIndex)
  );
}

function renderText(node: Text, context: MarkdownRenderContext, suppressLinks: boolean): ReactNode {
  return tokenizeSlackText(node.value, sourceProtectionForText(node, context.source)).map(
    (token, index) => (
      <MrkdwnTokenView
        key={`${token.kind}-${String(index)}`}
        suppressLinks={suppressLinks}
        token={token}
      />
    ),
  );
}

function slackAutolinkParts(
  node: Link | LinkReference,
  context: MarkdownRenderContext,
): { readonly href: string; readonly label: string } | undefined {
  if (node.type !== "link") {
    return undefined;
  }
  const separator = node.url.indexOf("|");
  const raw = sourceForNode(node, context.source);
  if (separator <= 0 || raw !== `<${node.url}>` || !SLACK_AUTOLINK_PROTOCOL_RE.test(node.url)) {
    return undefined;
  }
  return {
    href: node.url.slice(0, separator),
    label: node.url.slice(separator + 1),
  };
}

function renderLink(
  node: Link | LinkReference,
  context: MarkdownRenderContext,
  suppressLinks: boolean,
  depth: number,
): ReactNode {
  const slackAutolink = slackAutolinkParts(node, context);
  const href =
    slackAutolink?.href ??
    (node.type === "link" ? node.url : (context.definitions.get(node.identifier)?.url ?? ""));
  const plainLabel = slackAutolink?.label ?? fallbackText(node);
  const visibleLabel = visibleLinkText(plainLabel, href);
  const content =
    slackAutolink !== undefined || visibleLabel !== plainLabel
      ? visibleLabel
      : renderPhrasing(node.children, context, depth + 1, true);
  const safe = suppressLinks ? undefined : safeHref(href);
  return safe === undefined ? (
    content
  ) : (
    <a {...stylex.props(styles.link)} href={safe} rel="noreferrer">
      {content}
    </a>
  );
}

function renderImage(
  node: Image | ImageReference,
  context: MarkdownRenderContext,
  suppressLinks: boolean,
): ReactNode {
  const href = node.type === "image" ? node.url : context.definitions.get(node.identifier)?.url;
  const safe = safeHref(href);
  const label = node.alt ?? "";
  return safe === undefined ? (
    <>!{label}</>
  ) : suppressLinks ? (
    <>
      !{label} ({safe})
    </>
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
  depth: number,
  suppressLinks: boolean,
): ReactNode {
  if (depth >= MARKDOWN_STRUCTURE_DEPTH_MAX) {
    return renderDepthFallback(node, context);
  }
  switch (node.type) {
    case "break":
      return <br />;
    case "delete":
      return (
        <s {...stylex.props(styles.strike)}>
          {renderPhrasing(node.children, context, depth + 1, suppressLinks)}
        </s>
      );
    case "emphasis":
      return (
        <em {...stylex.props(styles.italic)}>
          {renderPhrasing(node.children, context, depth + 1, suppressLinks)}
        </em>
      );
    case "footnoteReference":
      return <sup>{`[^${node.label ?? node.identifier}]`}</sup>;
    case "html":
      return node.value;
    case "image":
    case "imageReference":
      return renderImage(node, context, suppressLinks);
    case "inlineCode":
      return <code {...stylex.props(styles.inlineCode)}>{node.value}</code>;
    case "link":
    case "linkReference":
      return renderLink(node, context, suppressLinks, depth);
    case "strong":
      return (
        <strong {...stylex.props(styles.bold)}>
          {renderPhrasing(node.children, context, depth + 1, suppressLinks)}
        </strong>
      );
    case "text":
      return renderText(node, context, suppressLinks);
  }
  return assertNever(node);
}

function renderPhrasing(
  nodes: ReadonlyArray<PhrasingContent>,
  context: MarkdownRenderContext,
  depth: number,
  suppressLinks = false,
): ReactNode {
  return nodes.map((node, index) => (
    <Fragment key={nodeKey(node, index)}>
      {renderPhrasingNode(
        node,
        context,
        depth,
        suppressLinks || isProtectedLinkAutolink(nodes, index, context),
      )}
    </Fragment>
  ));
}

function phrasingView(
  nodes: ReadonlyArray<PhrasingContent>,
  context: MarkdownRenderContext,
  depth: number,
  inline = false,
  additionalStyle?: stylex.StyleXStyles,
): ReactElement {
  const props = stylex.props(styles.text, additionalStyle);
  const content = renderPhrasing(nodes, context, depth);
  return inline ? <span {...props}>{content}</span> : <div {...props}>{content}</div>;
}

function renderListItemChildren(
  node: ListItem,
  context: MarkdownRenderContext,
  loose: boolean,
  depth: number,
): ReactNode {
  return node.children.map((child, index) => (
    <Fragment key={nodeKey(child, index)}>
      {depth + 1 >= MARKDOWN_STRUCTURE_DEPTH_MAX
        ? renderDepthFallback(child, context)
        : child.type === "paragraph"
          ? phrasingView(
              child.children,
              context,
              depth + 2,
              !loose,
              loose ? styles.listParagraphLoose : undefined,
            )
          : renderRootNode(child, context, depth + 1)}
    </Fragment>
  ));
}

function renderListItem(
  node: ListItem,
  context: MarkdownRenderContext,
  ordered: boolean,
  depth: number,
  listSpread = false,
  taskList = false,
): ReactElement {
  if (depth >= MARKDOWN_STRUCTURE_DEPTH_MAX) {
    return <li>{renderDepthFallback(node, context)}</li>;
  }
  const task = taskList || (node.checked !== null && node.checked !== undefined);
  const checked = node.checked === true;
  const loose = listSpread || node.spread === true;
  const itemStyle = task
    ? styles.listItemTask
    : ordered
      ? styles.listItemOrdered
      : [styles.listItemBullet, styles.listBullet];
  const children = renderListItemChildren(node, context, loose, depth);
  return (
    <li {...stylex.props(itemStyle)}>
      {task ? (
        <span {...stylex.props(styles.listTaskCheckbox)}>
          <input
            {...stylex.props(styles.visuallyHidden)}
            aria-label={taskAccessibleName(node)}
            checked={checked}
            disabled
            readOnly
            type="checkbox"
          />
          <span
            {...stylex.props(styles.taskCheckboxBox, checked && styles.taskCheckboxBoxChecked)}
            aria-hidden="true"
          >
            {checked ? <CheckIcon size={14} /> : null}
          </span>
        </span>
      ) : null}
      {task ? (
        <div {...stylex.props(styles.listTaskContent, checked && styles.listTaskDone)}>
          {children}
        </div>
      ) : (
        children
      )}
    </li>
  );
}

function renderList(
  node: List,
  context: MarkdownRenderContext,
  depth: number,
  additionalStyle?: stylex.StyleXStyles,
): ReactElement {
  const ordered = node.ordered === true;
  // The Builder promotes a whole unordered list to a task list as soon as any
  // item carries task syntax: plain siblings get an unchecked checkbox.
  const taskList =
    !ordered && node.children.some((item) => item.checked === true || item.checked === false);
  const items = node.children.map((item, index) => (
    <Fragment key={nodeKey(item, index)}>
      {renderListItem(item, context, ordered, depth + 1, node.spread === true, taskList)}
    </Fragment>
  ));
  return ordered ? (
    <ol
      {...stylex.props(styles.list, styles.listOrdered, additionalStyle)}
      start={node.start === null ? undefined : node.start}
    >
      {items}
    </ol>
  ) : (
    <ul {...stylex.props(styles.list, additionalStyle)}>{items}</ul>
  );
}

function renderTableCell(
  node: TableCell | undefined,
  context: MarkdownRenderContext,
  header: boolean,
  alignment: "center" | "left" | "right" | null | undefined,
  depth: number,
  firstColumn = false,
  lastColumn = false,
  lastRow = false,
): ReactElement {
  const props = stylex.props(
    styles.tableCell,
    header && styles.tableHeader,
    firstColumn && styles.tableCellFirstColumn,
    header && firstColumn && styles.tableCornerTopStart,
    header && lastColumn && styles.tableCornerTopEnd,
    lastRow && firstColumn && styles.tableCornerBottomStart,
    lastRow && lastColumn && styles.tableCornerBottomEnd,
  );
  const content = node === undefined ? null : phrasingView(node.children, context, depth + 1);
  const style =
    alignment === null || alignment === undefined ? undefined : { textAlign: alignment };
  return header ? (
    <th {...props} scope="col" style={style}>
      {content}
    </th>
  ) : (
    <td {...props} style={style}>
      {content}
    </td>
  );
}

function renderTableRow(
  node: TableRow,
  context: MarkdownRenderContext,
  header: boolean,
  width: number,
  align: Table["align"],
  depth: number,
  lastRow = false,
): ReactElement {
  return (
    <tr>
      {Array.from({ length: width }, (_, index) => {
        const cell = node.children[index];
        return (
          <Fragment key={cell === undefined ? `empty-${String(index)}` : nodeKey(cell, index)}>
            {renderTableCell(
              cell,
              context,
              header,
              align?.[index],
              depth + 1,
              index === 0,
              index === width - 1,
              lastRow,
            )}
          </Fragment>
        );
      })}
    </tr>
  );
}

function renderTable(
  node: Table,
  context: MarkdownRenderContext,
  depth: number,
  additionalStyle?: stylex.StyleXStyles,
): ReactElement {
  const [header, ...rows] = node.children;
  return (
    <div {...stylex.props(styles.tableScroller, additionalStyle)}>
      <table {...stylex.props(styles.table)}>
        {header === undefined ? null : (
          <thead>
            {renderTableRow(
              header,
              context,
              true,
              header.children.length,
              node.align,
              depth + 1,
              rows.length === 0,
            )}
          </thead>
        )}
        <tbody>
          {rows.map((row, index) => (
            <Fragment key={nodeKey(row, index)}>
              {renderTableRow(
                row,
                context,
                false,
                header?.children.length ?? 0,
                node.align,
                depth + 1,
                index === rows.length - 1,
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The Builder converts a markdown block into Block Kit blocks: headings,
 * tables, and thematic breaks become header/table/divider blocks, everything
 * else runs inside rich_text blocks where each blank line is an 8px spacer
 * (measured 2026-09-05). Top-level rendering therefore adds that spacer after
 * every rich node that has a successor, while standalone blocks carry only
 * their own margins.
 */
function isStandaloneBlock(node: RootContent): boolean {
  return node.type === "heading" || node.type === "table" || node.type === "thematicBreak";
}

/** Wraps a block in the 8px spacer only when a successor follows it. */
function withSpacer(element: ReactElement, spacerAfter: boolean): ReactElement {
  return spacerAfter ? <div {...stylex.props(styles.mdSpacerAfter)}>{element}</div> : element;
}

function renderRootNode(
  node: RootContent,
  context: MarkdownRenderContext,
  depth: number,
  spacerAfter = false,
): ReactNode {
  if (depth >= MARKDOWN_STRUCTURE_DEPTH_MAX) {
    return renderDepthFallback(node, context);
  }
  const gap = spacerAfter ? styles.mdSpacerAfter : undefined;
  switch (node.type) {
    case "blockquote":
      return withSpacer(
        <blockquote {...stylex.props(styles.quote)}>
          {node.children.map((child, index) => (
            <Fragment key={nodeKey(child, index)}>
              {renderRootNode(child, context, depth + 1)}
            </Fragment>
          ))}
        </blockquote>,
        spacerAfter,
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
      return phrasingView([node], context, depth, node.type !== "break");
    case "code":
      return withSpacer(
        <CodePanel language={node.lang ?? undefined}>{node.value}</CodePanel>,
        spacerAfter,
      );
    case "definition":
      return null;
    case "footnoteDefinition":
      return (
        <div {...stylex.props(styles.text, gap)}>
          <sup>{`[^${node.label ?? node.identifier}]:`}</sup>
          {node.children.map((child, index) => (
            <Fragment key={nodeKey(child, index)}>
              {depth + 1 >= MARKDOWN_STRUCTURE_DEPTH_MAX
                ? renderDepthFallback(child, context)
                : child.type === "paragraph"
                  ? renderPhrasing(child.children, context, depth + 2)
                  : renderRootNode(child, context, depth + 1)}
            </Fragment>
          ))}
        </div>
      );
    case "heading":
      return (
        <div {...stylex.props(styles.heading, headingStyle(node.depth), styles.mdHeading)}>
          {phrasingView(node.children, context, depth + 1)}
        </div>
      );
    case "html":
    case "yaml":
      return <div {...stylex.props(styles.text, gap)}>{node.value}</div>;
    case "list":
      return renderList(node, context, depth, gap);
    case "listItem":
      return renderListItem(node, context, false, depth);
    case "paragraph":
      return phrasingView(node.children, context, depth + 1, false, gap);
    case "table":
      return renderTable(node, context, depth);
    case "tableCell":
      return renderTableCell(node, context, false, undefined, depth, true, true, true);
    case "tableRow":
      return (
        <table {...stylex.props(styles.table)}>
          <tbody>
            {renderTableRow(node, context, false, node.children.length, [], depth, true)}
          </tbody>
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
        <Fragment key={nodeKey(node, index)}>
          {renderRootNode(
            node,
            context,
            0,
            !isStandaloneBlock(node) && index < root.children.length - 1,
          )}
        </Fragment>
      ))}
    </>
  );
}
