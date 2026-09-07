import * as stylex from "@stylexjs/stylex";
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { XIcon } from "../icons.js";
import { isRecord, textObjectText } from "../runtime.js";
import { styles } from "../styles.js";
import type { ConfirmDialogData } from "../types.js";

export function confirmDialogData(value: unknown): ConfirmDialogData | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const text = value["text"];
  return isRecord(text) && typeof text["text"] === "string"
    ? (value as ConfirmDialogData)
    : undefined;
}

export function useConfirmation(): {
  readonly confirmed: (confirm: unknown, action: () => void) => void;
  readonly dialog: ReactNode;
} {
  const [pending, setPending] = useState<
    { readonly action: () => void; readonly confirm: ConfirmDialogData } | undefined
  >(undefined);
  const confirmed = (confirm: unknown, action: () => void): void => {
    const data = confirmDialogData(confirm);
    if (data === undefined) {
      action();
    } else {
      setPending({ action, confirm: data });
    }
  };
  const dialog =
    pending === undefined ? null : (
      <ConfirmDialog
        confirm={pending.confirm}
        onConfirm={() => {
          setPending(undefined);
          pending.action();
        }}
        onDeny={() => {
          setPending(undefined);
        }}
      />
    );
  return { confirmed, dialog };
}

function ConfirmDialog({
  confirm,
  onConfirm,
  onDeny,
}: {
  readonly confirm: ConfirmDialogData;
  readonly onConfirm: () => void;
  readonly onDeny: () => void;
}): ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);
  return (
    <div
      {...stylex.props(styles.dialogScrim)}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onDeny();
        }
      }}
    >
      <div
        {...stylex.props(styles.dialog)}
        aria-labelledby={titleId}
        aria-modal="true"
        data-dialog
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onDeny();
          }
        }}
        ref={dialogRef}
        role="alertdialog"
        tabIndex={-1}
      >
        <div {...stylex.props(styles.dialogHeader)}>
          <h1 {...stylex.props(styles.dialogTitle)} id={titleId}>
            {textObjectText(confirm.title) ?? ""}
          </h1>
          <button
            {...stylex.props(styles.dialogClose)}
            aria-label="Close"
            onClick={onDeny}
            type="button"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div {...stylex.props(styles.dialogText)}>{confirm.text.text}</div>
        <div {...stylex.props(styles.dialogFooter)}>
          <button
            {...stylex.props(styles.button, styles.buttonMedium, styles.dialogButton)}
            onClick={onDeny}
            type="button"
          >
            {textObjectText(confirm.deny) ?? "Cancel"}
          </button>
          <button
            {...stylex.props(
              styles.button,
              styles.buttonMedium,
              confirm.style === "danger" ? styles.buttonDanger : styles.buttonPrimary,
              styles.dialogButton,
              styles.dialogConfirm,
            )}
            onClick={onConfirm}
            type="button"
          >
            {textObjectText(confirm.confirm) ?? "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
