import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import { InteractiveElement } from "../elements/Elements.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  ActionsBlockData,
  BlockComponentProps,
  ContextActionsBlockData,
  InputBlockData,
} from "../types.js";
import { assertBlockType } from "../validation.js";

function useValidateBlock(
  block: unknown,
  type: "actions" | "context_actions" | "input",
  path: string,
): void {
  const { surface } = useBlockKitContext();
  assertBlockType(block, type, surface, path);
}

export function ActionsBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ActionsBlockData>): ReactElement {
  useValidateBlock(block, "actions", path);
  const sx = stylex.props(styles.block, styles.actions);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={block.block_id}
      data-block-type={block.type}
    >
      {block.elements.map((element, index) => (
        <InteractiveElement
          blockId={block.block_id}
          element={element}
          key={`${element.type}-${
            "action_id" in element ? (element.action_id ?? String(index)) : String(index)
          }`}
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
  useValidateBlock(block, "input", path);
  const sx = stylex.props(styles.block, styles.inputBlock);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={block.block_id}
      data-block-type={block.type}
    >
      <div {...stylex.props(styles.inputLabel)}>
        {block.label.text}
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
        <div {...stylex.props(styles.smallText)}>{block.hint.text}</div>
      )}
    </div>
  );
}

function contextActionText(
  block: ContextActionsBlockData,
  index: number,
  polarity: "negative" | "positive",
): string {
  const element = block.elements[index];
  if (element?.type !== "feedback_buttons") {
    return polarity;
  }
  return polarity === "positive"
    ? element.positive_button.text.text
    : element.negative_button.text.text;
}

export function ContextActionsBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ContextActionsBlockData>): ReactElement {
  useValidateBlock(block, "context_actions", path);
  const { onAction } = useBlockKitContext();
  const sx = stylex.props(styles.block, styles.actions);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={block.block_id}
      data-block-type={block.type}
    >
      {block.elements.map((element, index) => {
        if (element.type === "icon_button") {
          const buttonSx = stylex.props(styles.button, styles.iconButton);
          return (
            <button
              {...buttonSx}
              aria-label={element.accessibility_label ?? element.text.text}
              key={`${element.type}-${element.action_id ?? String(index)}`}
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
              {element.icon === "trash" ? "⌫" : element.icon}
            </button>
          );
        }
        return (
          <div
            {...stylex.props(styles.actions)}
            key={`${element.type}-${element.action_id ?? String(index)}`}
          >
            <button
              {...stylex.props(styles.button, styles.iconButton)}
              aria-label={contextActionText(block, index, "positive")}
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
              👍
            </button>
            <button
              {...stylex.props(styles.button, styles.iconButton)}
              aria-label={contextActionText(block, index, "negative")}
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
              👎
            </button>
          </div>
        );
      })}
    </div>
  );
}
