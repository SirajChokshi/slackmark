import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import { InteractiveElement } from "../elements/Elements.js";
import { SLACK_ICON_COMPONENTS, ThumbsDownIcon, ThumbsUpIcon } from "../icons.js";
import { blockIdentifier, discriminator, fallbackLabel, isRecord } from "../runtime.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  ActionsBlockData,
  BlockComponentProps,
  ContextActionsBlockData,
  InputBlockData,
} from "../types.js";

type FeedbackButtonsData = Extract<
  ContextActionsBlockData["elements"][number],
  { readonly type: "feedback_buttons" }
>;
type IconButtonData = Extract<
  ContextActionsBlockData["elements"][number],
  { readonly type: "icon_button" }
>;

function hasButtonText(value: unknown): boolean {
  return isRecord(value) && isRecord(value["text"]) && typeof value["text"]["text"] === "string";
}

/**
 * Runtime payloads may carry context-action shapes this renderer does not
 * know; validation no longer runs before render, so gate on the full
 * feedback shape instead of assuming every non-icon entry is feedback.
 */
function isFeedbackButtons(value: unknown): value is FeedbackButtonsData {
  return (
    isRecord(value) &&
    value["type"] === "feedback_buttons" &&
    hasButtonText(value["positive_button"]) &&
    hasButtonText(value["negative_button"])
  );
}

function isIconButton(value: unknown): value is IconButtonData {
  return (
    isRecord(value) &&
    value["type"] === "icon_button" &&
    hasButtonText(value) &&
    // The unknown-icon fallback renders the raw name as a text node.
    typeof value["icon"] === "string"
  );
}

export function ActionsBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ActionsBlockData>): ReactElement {
  const sx = stylex.props(styles.block, styles.actions);
  const elements = Array.isArray(block.elements) ? block.elements : [];
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      {elements.map((element, index) => (
        <InteractiveElement
          blockId={block.block_id}
          element={element}
          key={`${discriminator(element) ?? "unknown"}-${
            isRecord(element) && typeof element["action_id"] === "string"
              ? element["action_id"]
              : "action"
          }-${String(index)}`}
          path={`${path}.elements[${String(index)}]`}
        />
      ))}
    </div>
  );
}

export function InputBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<InputBlockData>): ReactElement {
  const sx = stylex.props(styles.block, styles.inputBlock);
  const label: unknown = block.label;
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      <div {...stylex.props(styles.inputLabel)}>
        {isRecord(label) && typeof label["text"] === "string"
          ? label["text"]
          : fallbackLabel(label, "input label")}
        {block.optional === true ? null : (
          <span {...stylex.props(styles.required)} aria-hidden="true">
            *
          </span>
        )}
      </div>
      <InteractiveElement
        blockId={block.block_id}
        element={block.element}
        path={`${path}.element`}
      />
      {block.hint === undefined ? null : (
        <div {...stylex.props(styles.smallText)}>
          {isRecord(block.hint) && typeof block.hint["text"] === "string"
            ? block.hint["text"]
            : fallbackLabel(block.hint, "input hint")}
        </div>
      )}
    </div>
  );
}

function contextActionText(
  element: FeedbackButtonsData,
  polarity: "negative" | "positive",
): string {
  return polarity === "positive"
    ? element.positive_button.text.text
    : element.negative_button.text.text;
}

export function ContextActionsBlock({
  block,
  className,
}: BlockComponentProps<ContextActionsBlockData>): ReactElement {
  const { onAction } = useBlockKitContext();
  const sx = stylex.props(styles.block, styles.actions);
  const elements: unknown = block.elements;
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      {Array.isArray(elements) ? (
        elements.map((element, index) => {
          if (isIconButton(element)) {
            const buttonSx = stylex.props(styles.button, styles.iconButton);
            // Known Slack icon names render a glyph; unknown names keep the
            // pre-existing readable fallback (the raw icon name).
            const IconGlyph = SLACK_ICON_COMPONENTS[element.icon];
            return (
              <button
                {...buttonSx}
                aria-label={element.accessibility_label ?? element.text.text}
                key={`${element.type}-${element.action_id ?? "button"}-${String(index)}`}
                onClick={() => {
                  if (element.action_id !== undefined) {
                    onAction?.({
                      actionId: element.action_id,
                      type: element.type,
                      ...(block.block_id === undefined ? {} : { blockId: block.block_id }),
                      ...(element.value === undefined ? {} : { value: element.value }),
                    });
                  }
                }}
                title={element.text.text}
                type="button"
              >
                {IconGlyph === undefined ? element.icon : <IconGlyph size={16} />}
              </button>
            );
          }
          if (!isFeedbackButtons(element)) {
            const unhandledSx = stylex.props(styles.unhandled);
            return (
              <div
                {...unhandledSx}
                data-unhandled-element={discriminator(element) ?? "unknown"}
                key={`unhandled-${String(index)}`}
              >
                {fallbackLabel(element, "context action")}
              </div>
            );
          }
          return (
            <div
              {...stylex.props(styles.actions)}
              key={`${element.type}-${element.action_id ?? "feedback"}-${String(index)}`}
            >
              <button
                {...stylex.props(styles.button, styles.iconButton)}
                aria-label={contextActionText(element, "positive")}
                onClick={() => {
                  if (element.action_id !== undefined) {
                    onAction?.({
                      actionId: element.action_id,
                      type: element.type,
                      value: element.positive_button.value,
                      ...(block.block_id === undefined ? {} : { blockId: block.block_id }),
                    });
                  }
                }}
                type="button"
              >
                <ThumbsUpIcon size={16} />
              </button>
              <button
                {...stylex.props(styles.button, styles.iconButton)}
                aria-label={contextActionText(element, "negative")}
                onClick={() => {
                  if (element.action_id !== undefined) {
                    onAction?.({
                      actionId: element.action_id,
                      type: element.type,
                      value: element.negative_button.value,
                      ...(block.block_id === undefined ? {} : { blockId: block.block_id }),
                    });
                  }
                }}
                type="button"
              >
                <ThumbsDownIcon size={16} />
              </button>
            </div>
          );
        })
      ) : (
        <div {...stylex.props(styles.unhandled)} data-unhandled-element="context_actions">
          {fallbackLabel(block, "context actions block")}
        </div>
      )}
    </div>
  );
}
