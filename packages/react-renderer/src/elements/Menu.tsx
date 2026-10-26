import * as stylex from "@stylexjs/stylex";
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { assertNever } from "../assert-never.js";
import { CheckIcon } from "../icons.js";
import { styles } from "../styles.js";

export interface MenuChoice {
  readonly description?: string | undefined;
  readonly group?: string | undefined;
  readonly label: string;
  readonly muted?: boolean | undefined;
  readonly value: string;
}

type ListRow =
  | { readonly kind: "divider"; readonly key: string }
  | { readonly kind: "header"; readonly key: string; readonly label: string }
  | { readonly choice: MenuChoice; readonly index: number; readonly kind: "option" };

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
  readonly variant: "select" | "time";
}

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
  const tinted = multiple || choices.some((choice) => choice.group !== undefined);
  useEffect(() => {
    const active = scrollerRef.current?.querySelector<HTMLElement>(
      `[id="${optionId(id, activeIndex)}"]`,
    );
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
          switch (row.kind) {
            case "divider":
              return (
                <div {...stylex.props(styles.listDivider)} key={row.key} role="presentation">
                  <hr {...stylex.props(styles.listDividerRule)} />
                </div>
              );
            case "header":
              return (
                <div
                  {...stylex.props(styles.listOption, styles.listGroupHeader)}
                  key={row.key}
                  role="presentation"
                >
                  <span {...stylex.props(styles.listOptionLabel)}>{row.label}</span>
                </div>
              );
            case "option": {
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
                      <span {...stylex.props(styles.listOptionDescription)}>
                        {choice.description}
                      </span>
                    )}
                  </span>
                  {tinted && active ? (
                    <span {...stylex.props(styles.listOptionShortcut)} aria-hidden="true">
                      <span {...stylex.props(styles.keyboardKey)}>Enter</span>
                    </span>
                  ) : null}
                </div>
              );
            }
            default:
              return assertNever(row);
          }
        })}
      </div>
    </div>
  );
}

interface MenuItem extends MenuChoice {
  readonly icon?: ReactNode;
}

export interface ActionMenuProps {
  readonly flush?: boolean | undefined;
  readonly header?: string | undefined;
  readonly id: string;
  readonly items: readonly MenuItem[];
  readonly label: string;
  readonly onClose: () => void;
  readonly onPick: (item: MenuItem) => void;
  readonly placement?: "below" | "beside" | undefined;
  readonly width?: "narrow" | "regular" | "wide" | undefined;
}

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
