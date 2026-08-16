import * as stylex from "@stylexjs/stylex";
import { useRef, useState, type ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import { EllipsisIcon } from "../icons.js";
import { isOptionalString, isRecord } from "../runtime.js";
import { safeHref } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import type { InteractiveElementData, OptionData } from "../types.js";
import { useConfirmGate } from "./ConfirmDialog.js";
import { isOptionList, optionValue } from "./element-support.js";
import { UnhandledElement } from "./UnhandledElement.js";
import { useDismissOnOutsidePress } from "./use-dismiss.js";

type OverflowElementData = Extract<InteractiveElementData, { readonly type: "overflow" }>;

export interface OverflowElementProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
  readonly element: OverflowElementData;
}

/**
 * The overflow menu opens its documented option list (2–5 options, each
 * optionally carrying a URL) from the ellipsis button
 * (docs.slack.dev/reference/block-kit/block-elements/overflow-menu-element).
 * Menu chrome is inferred pending the open-state harvest.
 */
export function OverflowElement({
  blockId,
  className,
  element,
}: OverflowElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const gate = useConfirmGate();
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLSpanElement | null>(null);
  useDismissOnOutsidePress(open, hostRef, () => {
    setOpen(false);
  });
  if (
    !isRecord(element) ||
    !isOptionalString(element["action_id"]) ||
    !isOptionList(element["options"])
  ) {
    return <UnhandledElement className={className} element={element} />;
  }
  const options: readonly OptionData[] = element.options;
  const hasConfirm = isRecord(element.confirm);

  const choose = (value: string, navigateTo?: string): void => {
    setOpen(false);
    gate.request(element.confirm, () => {
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          value,
          ...(blockId === undefined ? {} : { blockId }),
        });
      }
      if (navigateTo !== undefined) {
        window.location.assign(navigateTo);
      }
    });
  };

  const buttonSx = stylex.props(styles.button, styles.overflowButton);
  const wrapSx = stylex.props(styles.overflowMenuWrap);
  return (
    <span
      {...wrapSx}
      className={joinClassNames(wrapSx.className, className)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
        }
      }}
      ref={hostRef}
    >
      <button
        {...buttonSx}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More options"
        onClick={() => {
          setOpen((value) => !value);
        }}
        type="button"
      >
        {/* Overflow dots measured 3px wide on a 12px span (Builder capture) —
            the 16px ellipsis glyph reproduces both. */}
        <EllipsisIcon size={16} />
      </button>
      {open ? (
        <div {...stylex.props(styles.menu)} aria-label="More options" role="menu">
          {options.map((option, index) => {
            const value = optionValue(option, index);
            const href = safeHref(option.url);
            const content = (
              <span>
                {option.text.text}
                {option.description === undefined ? null : (
                  <span {...stylex.props(styles.menuOptionDescription)}>
                    {" "}
                    {option.description.text}
                  </span>
                )}
              </span>
            );
            if (href !== undefined) {
              return (
                <a
                  {...stylex.props(styles.menuOption)}
                  href={href}
                  key={value}
                  onClick={(event) => {
                    // A confirm object must intercept the navigation; resume
                    // it only after the confirm button is pressed (same as
                    // URL buttons). Plain URL options navigate natively.
                    if (hasConfirm) {
                      event.preventDefault();
                      choose(value, href);
                      return;
                    }
                    choose(value);
                  }}
                  rel="noreferrer"
                  role="menuitem"
                >
                  {content}
                </a>
              );
            }
            return (
              <button
                {...stylex.props(styles.menuOption)}
                key={value}
                onClick={() => {
                  choose(value);
                }}
                role="menuitem"
                type="button"
              >
                {content}
              </button>
            );
          })}
        </div>
      ) : null}
      {gate.dialog}
    </span>
  );
}
