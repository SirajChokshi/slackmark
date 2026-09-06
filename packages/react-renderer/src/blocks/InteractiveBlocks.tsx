import * as stylex from "@stylexjs/stylex";
import { useId, useState, type ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import { InteractiveElement, UnhandledElement, useConfirmation } from "../elements/Elements.js";
import { HoverTooltip } from "../elements/Tooltip.js";
import { getSlackIconComponent, ThumbsDownIcon, ThumbsUpIcon } from "../icons.js";
import {
  blockIdentifier,
  discriminator,
  fallbackLabel,
  isOptionalString,
  isRecord,
  textObjectText,
} from "../runtime.js";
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

const INPUT_LABEL_FALLBACKS = {
  channels_select: "Select a channel",
  checkboxes: "Options",
  conversations_select: "Select a conversation",
  datepicker: "Select a date",
  datetimepicker: "Select a date and time",
  email_text_input: "Email address",
  external_select: "Select an option",
  file_input: "File upload",
  multi_channels_select: "Select channels",
  multi_conversations_select: "Select conversations",
  multi_external_select: "Select options",
  multi_static_select: "Select options",
  multi_users_select: "Select people",
  number_input: "Number",
  plain_text_input: "Text input",
  radio_buttons: "Options",
  rich_text_input: "Text input",
  static_select: "Select an option",
  timepicker: "Select a time",
  url_text_input: "URL",
  users_select: "Select a person",
} as const satisfies Readonly<Record<InputBlockData["element"]["type"], string>>;

function inputBlockLabel(label: unknown, element: unknown): string {
  const text = textObjectText(label)?.trim();
  if (text !== undefined && text !== "") {
    return text;
  }
  const type = discriminator(element);
  if (type === undefined || !Object.hasOwn(INPUT_LABEL_FALLBACKS, type)) {
    return "Input";
  }
  const fallback: unknown = Reflect.get(INPUT_LABEL_FALLBACKS, type);
  return typeof fallback === "string" ? fallback : "Input";
}

function hasButtonText(value: unknown): boolean {
  return isRecord(value) && textObjectText(value["text"]) !== undefined;
}

/**
 * Runtime payloads may carry context-action shapes this renderer does not
 * know; validation no longer runs before render, so gate on the full
 * feedback shape instead of assuming every non-icon entry is feedback.
 */
function isFeedbackButtons(value: unknown): value is FeedbackButtonsData {
  if (
    !isRecord(value) ||
    value["type"] !== "feedback_buttons" ||
    !isOptionalString(value["action_id"])
  ) {
    return false;
  }
  const positiveButton = value["positive_button"];
  const negativeButton = value["negative_button"];
  return (
    isRecord(positiveButton) &&
    hasButtonText(positiveButton) &&
    typeof positiveButton["value"] === "string" &&
    isRecord(negativeButton) &&
    hasButtonText(negativeButton) &&
    typeof negativeButton["value"] === "string"
  );
}

function isIconButton(value: unknown): value is IconButtonData {
  return (
    isRecord(value) &&
    value["type"] === "icon_button" &&
    hasButtonText(value) &&
    isOptionalString(value["accessibility_label"]) &&
    isOptionalString(value["action_id"]) &&
    isOptionalString(value["value"]) &&
    // The unknown-icon fallback renders the raw name as a text node.
    typeof value["icon"] === "string"
  );
}

/** Slack shows this many action elements before folding the rest behind "+ N more". */
const VISIBLE_ACTIONS = 5;

function isChoiceGroup(element: unknown): boolean {
  const type = discriminator(element);
  return type === "checkboxes" || type === "radio_buttons";
}

/**
 * Slack's actions block (measured 2026-09-06 on all three surfaces): elements
 * flow 8px apart with 8px above every row; checkbox and radio groups take a
 * row of their own; only the first five elements show, the rest fold behind a
 * "+ N more" button that expands them in place. Modals lay the elements out
 * as a stretched two-column grid instead.
 */
export function ActionsBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ActionsBlockData>): ReactElement {
  const { surface } = useBlockKitContext();
  const [expanded, setExpanded] = useState(false);
  const modal = surface === "modal";
  const sx = stylex.props(styles.block, styles.actions, modal && styles.actionsGrid);
  const elements = Array.isArray(block.elements) ? block.elements : [];
  const folded = !expanded && elements.length > VISIBLE_ACTIONS;
  const shown = folded ? elements.slice(0, VISIBLE_ACTIONS) : elements;
  const cellSx = (element: unknown) =>
    stylex.props(
      styles.actionsCell,
      isChoiceGroup(element) && styles.actionsCellFull,
      modal && !isChoiceGroup(element) && styles.actionsCellModal,
    );
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      {shown.map((element, index) => (
        <div
          {...cellSx(element)}
          key={`${discriminator(element) ?? "unknown"}-${
            isRecord(element) && typeof element["action_id"] === "string"
              ? element["action_id"]
              : "action"
          }-${String(index)}`}
        >
          <InteractiveElement
            blockId={blockIdentifier(block)}
            element={element}
            fill={modal && !isChoiceGroup(element)}
            path={`${path}.elements[${String(index)}]`}
          />
        </div>
      ))}
      {folded ? (
        <div {...stylex.props(styles.actionsCell, modal && styles.actionsCellModal)}>
          <button
            {...stylex.props(
              styles.button,
              surface === "home" && styles.buttonMedium,
              styles.buttonMore,
              modal && styles.controlFill,
            )}
            onClick={() => {
              setExpanded(true);
            }}
            type="button"
          >
            + {String(elements.length - VISIBLE_ACTIONS)} more
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function InputBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<InputBlockData>): ReactElement {
  const labelId = useId();
  const sx = stylex.props(styles.block, styles.inputBlock);
  const label: unknown = block.label;
  const labelText = inputBlockLabel(label, block.element);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      {/* The Builder marks neither required nor optional inputs on the label. */}
      <div {...stylex.props(styles.inputLabel)} id={labelId}>
        {labelText}
      </div>
      <InteractiveElement
        aria-labelledby={labelId}
        blockId={blockIdentifier(block)}
        element={block.element}
        path={`${path}.element`}
        placement="input"
      />
      {block.hint === undefined ? null : (
        <div {...stylex.props(styles.inputHintLine)}>
          <span {...stylex.props(styles.smallText, styles.inputHint)}>
            {textObjectText(block.hint) ?? fallbackLabel(block.hint, "input hint")}
          </span>
        </div>
      )}
    </div>
  );
}

export function ContextActionsBlock({
  block,
  className,
}: BlockComponentProps<ContextActionsBlockData>): ReactElement {
  const { onAction } = useBlockKitContext();
  const { confirmed, dialog } = useConfirmation();
  const sx = stylex.props(styles.block, styles.contextActions);
  const elements: unknown = block.elements;
  const blockId = blockIdentifier(block);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockIdentifier(block)}
      data-block-type={block.type}
    >
      {dialog}
      {Array.isArray(elements) ? (
        elements.map((element, index) => {
          if (isIconButton(element)) {
            const buttonSx = stylex.props(styles.contextActionButton);
            // Known Slack icon names render a glyph; unknown names keep the
            // pre-existing readable fallback (the raw icon name).
            const IconGlyph = getSlackIconComponent(element.icon);
            return (
              <HoverTooltip
                key={`${element.type}-${element.action_id ?? "button"}-${String(index)}`}
                label={element.text.text}
              >
                <button
                  {...buttonSx}
                  aria-label={element.accessibility_label ?? element.text.text}
                  onClick={() => {
                    confirmed(element.confirm, () => {
                      if (element.action_id !== undefined) {
                        onAction?.({
                          actionId: element.action_id,
                          type: element.type,
                          ...(blockId === undefined ? {} : { blockId }),
                          ...(element.value === undefined ? {} : { value: element.value }),
                        });
                      }
                    });
                  }}
                  type="button"
                >
                  {IconGlyph === undefined ? element.icon : <IconGlyph size={18} />}
                </button>
              </HoverTooltip>
            );
          }
          if (!isFeedbackButtons(element)) {
            return (
              <UnhandledElement
                as="div"
                category="context action"
                element={element}
                key={`unhandled-${String(index)}`}
              />
            );
          }
          return (
            <div
              {...stylex.props(styles.contextActions)}
              key={`${element.type}-${element.action_id ?? "feedback"}-${String(index)}`}
            >
              <HoverTooltip label={element.positive_button.text.text}>
                <button
                  {...stylex.props(styles.contextActionButton)}
                  aria-label={element.positive_button.text.text}
                  onClick={() => {
                    if (element.action_id !== undefined) {
                      onAction?.({
                        actionId: element.action_id,
                        type: element.type,
                        value: element.positive_button.value,
                        ...(blockId === undefined ? {} : { blockId }),
                      });
                    }
                  }}
                  type="button"
                >
                  <ThumbsUpIcon size={18} />
                </button>
              </HoverTooltip>
              <HoverTooltip label={element.negative_button.text.text}>
                <button
                  {...stylex.props(styles.contextActionButton)}
                  aria-label={element.negative_button.text.text}
                  onClick={() => {
                    if (element.action_id !== undefined) {
                      onAction?.({
                        actionId: element.action_id,
                        type: element.type,
                        value: element.negative_button.value,
                        ...(blockId === undefined ? {} : { blockId }),
                      });
                    }
                  }}
                  type="button"
                >
                  <ThumbsDownIcon size={18} />
                </button>
              </HoverTooltip>
            </div>
          );
        })
      ) : (
        <UnhandledElement as="div" category="context actions block" element={block} />
      )}
    </div>
  );
}
