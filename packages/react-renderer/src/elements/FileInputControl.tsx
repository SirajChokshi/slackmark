import * as stylex from "@stylexjs/stylex";
import { useId, useState, type DragEvent, type ReactElement } from "react";
import {
  FILE_INPUT_MAX_FILES_DEFAULT,
  FILE_INPUT_MAX_FILES_LIMIT,
  FILE_INPUT_MAX_FILES_MIN,
} from "../constants.js";
import { useBlockKitContext } from "../context.js";
import { PaperclipIcon, UploadIcon, XIcon } from "../icons.js";
import { joinClassNames, styles } from "../styles.js";
import type { InteractiveElementData } from "../types.js";

type FileInputElementData = Extract<InteractiveElementData, { readonly type: "file_input" }>;

export interface FileInputControlProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
  readonly element: FileInputElementData;
}

function boundedMaxFiles(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw)) {
    return FILE_INPUT_MAX_FILES_DEFAULT;
  }
  return Math.min(FILE_INPUT_MAX_FILES_LIMIT, Math.max(FILE_INPUT_MAX_FILES_MIN, Math.trunc(raw)));
}

function fileNames(list: FileList | null): readonly string[] {
  return list === null ? [] : Array.from(list, (file) => file.name);
}

/**
 * Slack `filetypes` is an array of extensions (`["png", "jpg"]`); the native
 * `accept` hint is not enough because drag-and-drop and some browsers skip it.
 * docs.slack.dev/reference/block-kit/block-elements/file-input-element
 */
function matchesFiletypes(name: string, filetypes: readonly string[] | undefined): boolean {
  if (filetypes === undefined || filetypes.length === 0) {
    return true;
  }
  const separator = name.lastIndexOf(".");
  if (separator < 0 || separator === name.length - 1) {
    return false;
  }
  const extension = name.slice(separator + 1).toLowerCase();
  return filetypes.some((type) => {
    const normalized = type.startsWith(".") ? type.slice(1) : type;
    return normalized.toLowerCase() === extension;
  });
}

/**
 * Slack's modal file input accepts drag-and-drop or click-to-browse
 * (docs.slack.dev/reference/block-kit/block-elements/file-input-element).
 * The drop-zone chrome is inferred pending a client harvest; a hidden native
 * input keeps browsing genuinely functional.
 */
export function FileInputControl({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
}: FileInputControlProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const inputId = useId();
  const [files, setFiles] = useState<readonly string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const maxFiles = boundedMaxFiles(element.max_files);

  const apply = (next: readonly string[]): void => {
    setFiles(next);
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        values: next,
        ...(blockId === undefined ? {} : { blockId }),
      });
    }
  };

  const add = (names: readonly string[]): void => {
    const accepted = names.filter((name) => matchesFiletypes(name, element.filetypes));
    if (accepted.length > 0) {
      apply([...files, ...accepted].slice(0, maxFiles));
    }
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setDragOver(false);
    add(fileNames(event.dataTransfer.files));
  };

  const wrapSx = stylex.props(styles.inputIconWrap);
  return (
    <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
      <input
        {...stylex.props(styles.visuallyHidden)}
        accept={element.filetypes?.map((type) => `.${type}`).join(",")}
        aria-labelledby={ariaLabelledBy}
        id={inputId}
        multiple={maxFiles > 1}
        onChange={(event) => {
          add(fileNames(event.currentTarget.files));
          // Allow re-choosing the same file after a token is removed.
          event.currentTarget.value = "";
        }}
        type="file"
      />
      <label
        {...stylex.props(styles.fileDrop, dragOver && styles.fileDropActive)}
        data-drop-zone
        htmlFor={inputId}
        onDragLeave={() => {
          setDragOver(false);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDrop={onDrop}
      >
        <UploadIcon size={16} />
        <span>
          Drag and drop {maxFiles > 1 ? "files" : "a file"} here or{" "}
          <span {...stylex.props(styles.fileDropBrowse)}>browse</span>
        </span>
      </label>
      {files.length === 0 ? null : (
        <span {...stylex.props(styles.fileChipList)}>
          {files.map((name, index) => (
            <span {...stylex.props(styles.fileChip)} key={`${name}-${String(index)}`}>
              <PaperclipIcon size={14} />
              {name}
              <button
                {...stylex.props(styles.fileChipRemove)}
                aria-label={`Remove ${name}`}
                onClick={() => {
                  apply(files.filter((_, fileIndex) => fileIndex !== index));
                }}
                type="button"
              >
                <XIcon size={12} />
              </button>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
