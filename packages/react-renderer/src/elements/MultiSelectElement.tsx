import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import { CheckIcon, XIcon } from "../icons.js";
import { joinClassNames, styles } from "../styles.js";
import { useConfirmGate } from "./ConfirmDialog.js";
import {
  isRenderableSelect,
  maxSelectedItems,
  selectRenderModel,
  wantsInitialFocus,
  type MultiSelectElementData,
  type SelectChoice,
} from "./element-support.js";
import { UnhandledElement } from "./UnhandledElement.js";
import { useDismissOnOutsidePress } from "./use-dismiss.js";

export interface MultiSelectElementProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
  readonly element: MultiSelectElementData;
}

/**
 * Stands in for the workspace-backed option list when a preview has nothing
 * to enumerate (external data sources and user/conversation/channel
 * directories) — the same affordance the single select shows.
 */
const PREVIEW_CHOICE: SelectChoice = {
  description: undefined,
  label: "Preview option",
  value: "preview",
};

/**
 * Slack multi selects render selections as removable tokens inside a
 * select-pill box and list options in a popover
 * (docs.slack.dev/reference/block-kit/block-elements/multi-select-menu-element).
 * Token/menu geometry is inferred from the measured single-select pill
 * pending a Builder/client harvest (baseline open questions).
 */
export function MultiSelectElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
}: MultiSelectElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const gate = useConfirmGate();
  const [picked, setPicked] = useState<readonly string[] | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controlRef = useRef<HTMLDivElement | null>(null);
  useDismissOnOutsidePress(open, hostRef, () => {
    setOpen(false);
  });
  const focusOnLoad = wantsInitialFocus(element);
  useEffect(() => {
    if (focusOnLoad) {
      controlRef.current?.focus();
    }
  }, [focusOnLoad]);
  if (!isRenderableSelect(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const model = selectRenderModel(element);
  const selected = picked ?? model.initialValues;
  const selectedSet = new Set(selected);
  const choices = model.choices.length === 0 ? [PREVIEW_CHOICE] : model.choices;
  const labelByValue = new Map(choices.map((choice) => [choice.value, choice.label]));
  const max = maxSelectedItems(element);
  const atMax = max !== undefined && selected.length >= max;

  const applySelection = (next: readonly string[]): void => {
    gate.request(element.confirm, () => {
      setPicked(next);
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          values: next,
          ...(blockId === undefined ? {} : { blockId }),
        });
      }
    });
  };

  const toggleValue = (value: string): void => {
    if (selectedSet.has(value)) {
      applySelection(selected.filter((entry) => entry !== value));
      return;
    }
    if (atMax) {
      return;
    }
    applySelection([...selected, value]);
  };

  const onControlKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const wrapSx = stylex.props(styles.menuWrap);
  return (
    <div {...wrapSx} className={joinClassNames(wrapSx.className, className)} ref={hostRef}>
      <div
        {...stylex.props(styles.multiSelect)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={model.label}
        aria-labelledby={ariaLabelledBy}
        data-element-type={element.type}
        onClick={() => {
          setOpen((value) => !value);
        }}
        onKeyDown={onControlKeyDown}
        ref={controlRef}
        role="combobox"
        tabIndex={0}
      >
        {selected.length === 0 ? (
          <span {...stylex.props(styles.selectPlaceholder)}>{model.label}</span>
        ) : (
          selected.map((value) => {
            const label = labelByValue.get(value) ?? value;
            return (
              <span {...stylex.props(styles.token)} key={value}>
                {label}
                <button
                  {...stylex.props(styles.tokenRemove)}
                  aria-label={`Remove ${label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    applySelection(selected.filter((entry) => entry !== value));
                  }}
                  type="button"
                >
                  <XIcon size={12} />
                </button>
              </span>
            );
          })
        )}
      </div>
      {open ? (
        <div
          {...stylex.props(styles.menu)}
          aria-label={model.label}
          aria-multiselectable="true"
          role="listbox"
        >
          {choices.map((choice) => {
            const isChosen = selectedSet.has(choice.value);
            const disabled = !isChosen && atMax;
            return (
              <div
                {...stylex.props(styles.menuOption, disabled && styles.menuOptionDisabled)}
                aria-disabled={disabled || undefined}
                aria-selected={isChosen}
                key={choice.value}
                onClick={() => {
                  if (!disabled) {
                    toggleValue(choice.value);
                  }
                }}
                role="option"
              >
                <span>
                  {choice.label}
                  {choice.description === undefined ? null : (
                    <span {...stylex.props(styles.menuOptionDescription)}>
                      {" "}
                      {choice.description}
                    </span>
                  )}
                </span>
                {isChosen ? (
                  <span {...stylex.props(styles.menuOptionCheck)} aria-hidden="true">
                    <CheckIcon size={14} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {gate.dialog}
    </div>
  );
}
