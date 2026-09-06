import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, type KeyboardEvent, type ReactElement, type RefObject } from "react";
import { CheckIcon } from "../icons.js";
import { styles } from "../styles.js";

/**
 * Popovers Slack opens under its controls: the searchable option list behind
 * selects and time pickers, and the overflow button's action menu. Both are
 * rendered in place (absolutely positioned inside the control's wrapper) so
 * theme tokens keep applying and server rendering needs no portal. Geometry
 * and colours are the Builder's (docs/slack-style-baseline.md, "Popovers").
 */

interface MenuChoice {
  readonly label: string;
  /** Drawn in the muted tone (Slack's "Clear selection" row). */
  readonly muted?: boolean | undefined;
  readonly value: string;
}

/** Close an open popover when the pointer lands outside its anchor. */
export function useDismissOnOutsidePress(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (anchor.current !== null && target instanceof Node && !anchor.current.contains(target)) {
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, anchor, close]);
}

export function optionId(listId: string, index: number): string {
  return `${listId}-option-${String(index)}`;
}

export interface OptionListProps {
  readonly activeIndex: number;
  readonly choices: readonly MenuChoice[];
  readonly id: string;
  readonly label: string;
  readonly multiple: boolean;
  readonly onPick: (choice: MenuChoice) => void;
  readonly selected: readonly string[];
  /** Select lists never shrink below 322px; time lists follow their control. */
  readonly variant: "select" | "time";
}

/**
 * The listbox popover: 28px rows with 24px insets on a 12px-padded list that
 * scrolls past 240px. Single lists fill the active row link-blue; multi
 * lists tint it and show the Enter keycap. Selected rows turn link-blue with
 * a check in the 18px gutter before the label. The active row follows the
 * keyboard only — in the Builder, hovering a row changes nothing.
 */
export function OptionList({
  activeIndex,
  choices,
  id,
  label,
  multiple,
  onPick,
  selected,
  variant,
}: OptionListProps): ReactElement {
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const active = scrollerRef.current?.querySelector<HTMLElement>(
      `[id="${optionId(id, activeIndex)}"]`,
    );
    // jsdom has no scrollIntoView.
    if (active !== null && active !== undefined && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, id]);
  return (
    <div
      {...stylex.props(styles.listPopover, variant === "select" && styles.listPopoverSelect)}
      data-popover="list"
    >
      <div
        {...stylex.props(styles.listScroller)}
        aria-label={label}
        aria-multiselectable={multiple ? true : undefined}
        id={id}
        ref={scrollerRef}
        role="listbox"
      >
        {choices.map((choice, index) => {
          const active = index === activeIndex;
          const isSelected = selected.includes(choice.value);
          return (
            <div
              {...stylex.props(
                styles.listOption,
                active && (multiple ? styles.listOptionActiveMulti : styles.listOptionActive),
                (!active || multiple) && isSelected && styles.listOptionSelected,
                !active && choice.muted === true && styles.listOptionMuted,
              )}
              aria-selected={isSelected}
              data-option-value={choice.value}
              id={optionId(id, index)}
              key={choice.value}
              onClick={() => {
                onPick(choice);
              }}
              onMouseDown={(event) => {
                // Keep focus (and the popover) on the control's input.
                event.preventDefault();
              }}
              role="option"
            >
              {isSelected ? (
                <span {...stylex.props(styles.listOptionCheck)} aria-hidden="true">
                  <CheckIcon size={16} />
                </span>
              ) : null}
              <span {...stylex.props(styles.listOptionLabel)}>{choice.label}</span>
              {multiple && active ? (
                <span {...stylex.props(styles.listOptionShortcut)} aria-hidden="true">
                  <span {...stylex.props(styles.keyboardKey)}>Enter</span>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface ActionMenuProps {
  readonly id: string;
  readonly items: readonly MenuChoice[];
  readonly label: string;
  readonly onClose: () => void;
  readonly onPick: (item: MenuChoice) => void;
}

/** The overflow button's menu: focus lands on the first item, arrows move it. */
export function ActionMenu({ id, items, label, onClose, onPick }: ActionMenuProps): ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [],
    );
    const current = buttons.indexOf(document.activeElement as HTMLElement);
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        buttons[(current + 1) % buttons.length]?.focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        buttons[(current - 1 + buttons.length) % buttons.length]?.focus();
        break;
      case "Home":
        event.preventDefault();
        buttons[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        buttons[buttons.length - 1]?.focus();
        break;
      case "Escape":
      case "Tab":
        event.preventDefault();
        onClose();
        break;
      default:
        break;
    }
  };
  return (
    <div {...stylex.props(styles.menuPopover)} data-popover="menu">
      <div
        {...stylex.props(styles.menuItems)}
        aria-label={label}
        id={id}
        onKeyDown={onKeyDown}
        ref={menuRef}
        role="menu"
      >
        {items.map((item) => (
          <button
            {...stylex.props(styles.menuItem)}
            data-option-value={item.value}
            key={item.value}
            onClick={() => {
              onPick(item);
            }}
            role="menuitem"
            tabIndex={-1}
            type="button"
          >
            <span {...stylex.props(styles.menuItemLabel)}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
