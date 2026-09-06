import * as stylex from "@stylexjs/stylex";
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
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
  /** Secondary text after the label (option `description`). */
  readonly description?: string | undefined;
  /** Option-group label; consecutive choices sharing one sit under its header. */
  readonly group?: string | undefined;
  readonly label: string;
  /** Drawn in the muted tone (Slack's "Clear selection" row). */
  readonly muted?: boolean | undefined;
  readonly value: string;
}

type ListRow =
  | { readonly kind: "divider"; readonly key: string }
  | { readonly kind: "header"; readonly key: string; readonly label: string }
  | { readonly choice: MenuChoice; readonly index: number; readonly kind: "option" };

/**
 * Rows of the list: option groups get a header row and, between groups, a
 * divider row; `index` counts selectable options only (the keyboard cursor).
 */
function listRows(choices: readonly MenuChoice[]): readonly ListRow[] {
  const rows: ListRow[] = [];
  let group: string | undefined;
  choices.forEach((choice, index) => {
    if (choice.group !== undefined && choice.group !== group) {
      if (group !== undefined) {
        rows.push({ key: `divider-${String(index)}`, kind: "divider" });
      }
      rows.push({ key: `header-${String(index)}`, kind: "header", label: choice.group });
    }
    group = choice.group;
    rows.push({ choice, index, kind: "option" });
  });
  return rows;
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
 * scrolls past 240px. Single flat lists fill the active row link-blue; multi
 * and grouped lists tint it and show the Enter keycap. Selected rows turn
 * link-blue with a check in the 18px gutter before the label; descriptions
 * follow the label 4px later at 13px in the muted tone. Option groups add a
 * 28px header row in the secondary tone, indent their options 8px more, and
 * separate groups with a 16px divider row. The active row follows the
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
  const rows = listRows(choices);
  const grouped = choices.some((choice) => choice.group !== undefined);
  // Multi and grouped lists use Slack's tinted "pseudo-active" row.
  const tinted = multiple || grouped;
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
        {rows.map((row) => {
          if (row.kind === "divider") {
            return (
              <div {...stylex.props(styles.listDivider)} key={row.key} role="presentation">
                <hr {...stylex.props(styles.listDividerRule)} />
              </div>
            );
          }
          if (row.kind === "header") {
            return (
              <div
                {...stylex.props(styles.listOption, styles.listGroupHeader)}
                key={row.key}
                role="presentation"
              >
                <span {...stylex.props(styles.listOptionLabel)}>{row.label}</span>
              </div>
            );
          }
          const { choice, index } = row;
          const active = index === activeIndex;
          const isSelected = selected.includes(choice.value);
          return (
            <div
              {...stylex.props(
                styles.listOption,
                choice.group !== undefined && styles.listGroupOption,
                active && (tinted ? styles.listOptionActiveMulti : styles.listOptionActive),
                (!active || tinted) && isSelected && styles.listOptionSelected,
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
              <span {...stylex.props(styles.listOptionLabel, styles.listOptionText)}>
                <span>{choice.label}</span>
                {choice.description === undefined ? null : (
                  <span {...stylex.props(styles.listOptionDescription)}>{choice.description}</span>
                )}
              </span>
              {tinted && active ? (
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

interface MenuItem extends MenuChoice {
  /** A 16px glyph in the 20px slot before the label (Slack's c-menu_item__icon). */
  readonly icon?: ReactNode;
}

export interface ActionMenuProps {
  /** Sits directly under its anchor instead of 4px below (data table menus). */
  readonly flush?: boolean | undefined;
  /** A muted 13px caption row above the items (Slack's c-menu_item__header). */
  readonly header?: string | undefined;
  readonly id: string;
  readonly items: readonly MenuItem[];
  readonly label: string;
  readonly onClose: () => void;
  readonly onPick: (item: MenuItem) => void;
  /** Below the anchor (default) or beside it — top-aligned, 4px before its start. */
  readonly placement?: "below" | "beside" | undefined;
  /** Menu width: the overflow menu's 250px, or 200px / 300px. */
  readonly width?: "narrow" | "regular" | "wide" | undefined;
}

/** The overflow button's menu: focus lands on the first item, arrows move it. */
export function ActionMenu({
  flush = false,
  header,
  id,
  items,
  label,
  onClose,
  onPick,
  placement = "below",
  width = "regular",
}: ActionMenuProps): ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Focus without scrolling: opening a menu must not move the page (and so
    // the pointer) under the item.
    menuRef.current
      ?.querySelector<HTMLElement>("[role='menuitem']")
      ?.focus({ preventScroll: true });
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
    <div
      {...stylex.props(
        styles.menuPopover,
        width === "narrow" && styles.menuPopoverNarrow,
        width === "wide" && styles.menuPopoverWide,
        flush && styles.menuPopoverFlush,
        placement === "beside" && styles.menuPopoverBeside,
      )}
      data-popover="menu"
    >
      <div
        {...stylex.props(styles.menuItems)}
        aria-label={label}
        id={id}
        onKeyDown={onKeyDown}
        ref={menuRef}
        role="menu"
      >
        {header === undefined ? null : (
          <div {...stylex.props(styles.menuHeader)} role="presentation">
            {header}
          </div>
        )}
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
            {item.icon === undefined ? null : (
              <span {...stylex.props(styles.menuItemIcon)} aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span {...stylex.props(styles.menuItemLabel)}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
