import * as stylex from "@stylexjs/stylex";
import { useEffect, useId, useRef, type ReactElement } from "react";
import { XIcon } from "../icons.js";
import { isRecord } from "../runtime.js";
import { styles } from "../styles.js";
import type { ConfirmDialogData } from "../types.js";

/** A `confirm` object with a usable `text`; anything else is ignored. */
export function confirmDialogData(value: unknown): ConfirmDialogData | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const text = value["text"];
  return isRecord(text) && typeof text["text"] === "string"
    ? (value as ConfirmDialogData)
    : undefined;
}

export interface ConfirmDialogProps {
  readonly confirm: ConfirmDialogData;
  readonly onConfirm: () => void;
  readonly onDeny: () => void;
}

/**
 * The confirmation dialog Slack opens for an element's `confirm` object
 * (measured in the Builder 2026-09-06): the same 520px card as the picker
 * dialog — 68px header with the title (empty when omitted) and close button,
 * a body that prints `text` as written (the Builder does not format mrkdwn
 * here) on one 22px line, and a 76px footer with the deny button (outline,
 * "Cancel" by default) and the confirm button (primary, or danger when the
 * object says so; "OK" by default).
 */
export function ConfirmDialog({ confirm, onConfirm, onDeny }: ConfirmDialogProps): ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);
  return (
    <div
      {...stylex.props(styles.dialogScrim)}
      data-dialog-scrim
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
        data-dialog="confirm"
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
            {confirm.title?.text ?? ""}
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
            {confirm.deny?.text ?? "Cancel"}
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
            {confirm.confirm?.text ?? "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
