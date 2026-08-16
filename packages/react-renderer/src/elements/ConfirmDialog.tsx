import * as stylex from "@stylexjs/stylex";
import { useId, useState, type ReactElement } from "react";
import { isRecord, textObjectText } from "../runtime.js";
import type { UnknownRecord } from "../runtime.js";
import { styles } from "../styles.js";
import { Text } from "../text/Text.js";
import type { TextObjectData } from "../types.js";

export interface ConfirmDialogProps {
  /** The documented confirm composition object, already shape-checked to a record. */
  readonly confirm: UnknownRecord;
  readonly onConfirm: () => void;
  readonly onDeny: () => void;
}

function isRenderableText(value: unknown): value is TextObjectData {
  return isRecord(value) && typeof value["text"] === "string";
}

/**
 * The confirmation dialog composition object
 * (docs.slack.dev/reference/block-kit/composition-objects/confirmation-dialog-object):
 * title, body text, and deny/confirm buttons; `style: "danger"` turns the
 * confirm button red. Slack presents it as a centered modal over a dimmed
 * overlay; visual geometry is inferred pending a client harvest.
 */
export function ConfirmDialog({ confirm, onConfirm, onDeny }: ConfirmDialogProps): ReactElement {
  const titleId = useId();
  const title = textObjectText(confirm["title"]) ?? "Are you sure?";
  const confirmLabel = textObjectText(confirm["confirm"]) ?? "Confirm";
  const denyLabel = textObjectText(confirm["deny"]) ?? "Cancel";
  const text: unknown = confirm["text"];
  return (
    <div
      {...stylex.props(styles.confirmBackdrop)}
      data-confirm-backdrop
      onClick={onDeny}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onDeny();
        }
      }}
    >
      <div
        {...stylex.props(styles.confirmDialog)}
        aria-labelledby={titleId}
        aria-modal="true"
        onClick={(event) => {
          event.stopPropagation();
        }}
        role="dialog"
      >
        <h2 {...stylex.props(styles.confirmTitle)} id={titleId}>
          {title}
        </h2>
        {isRenderableText(text) ? (
          <div {...stylex.props(styles.confirmText)}>
            <Text text={text} />
          </div>
        ) : null}
        <div {...stylex.props(styles.confirmActions)}>
          <button
            {...stylex.props(styles.button, styles.buttonLarge)}
            onClick={onDeny}
            type="button"
          >
            {denyLabel}
          </button>
          <button
            {...stylex.props(
              styles.button,
              styles.buttonLarge,
              confirm["style"] === "danger" ? styles.buttonDanger : styles.buttonPrimary,
            )}
            autoFocus
            onClick={onConfirm}
            type="button"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PendingConfirm {
  readonly confirm: UnknownRecord;
  readonly fire: () => void;
}

export interface ConfirmGate {
  /** The open dialog, or null; render it inside the host element's tree. */
  readonly dialog: ReactElement | null;
  /**
   * Runs `fire` immediately when the element carries no confirm object;
   * otherwise opens the dialog and defers `fire` to the confirm button.
   */
  readonly request: (confirm: unknown, fire: () => void) => void;
}

export function useConfirmGate(): ConfirmGate {
  const [pending, setPending] = useState<PendingConfirm | undefined>(undefined);
  const request = (confirm: unknown, fire: () => void): void => {
    if (!isRecord(confirm)) {
      fire();
      return;
    }
    setPending({ confirm, fire });
  };
  const dialog =
    pending === undefined ? null : (
      <ConfirmDialog
        confirm={pending.confirm}
        onConfirm={() => {
          setPending(undefined);
          pending.fire();
        }}
        onDeny={() => {
          setPending(undefined);
        }}
      />
    );
  return { dialog, request };
}
