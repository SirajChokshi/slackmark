import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, type ReactElement } from "react";
import { useBlockKitContext } from "../context.js";
import {
  BoldIcon,
  CodeIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  StrikethroughIcon,
  type IconProps,
} from "../icons.js";
import { joinClassNames, styles } from "../styles.js";
import { RichText } from "../text/RichText.js";
import type { InteractiveElementData } from "../types.js";
import { wantsInitialFocus } from "./element-support.js";

type RichTextInputElementData = Extract<
  InteractiveElementData,
  { readonly type: "rich_text_input" }
>;

export interface RichTextComposerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
  readonly element: RichTextInputElementData;
  readonly path?: string | undefined;
}

interface ToolbarCommand {
  readonly command: string | undefined;
  readonly icon: (props: IconProps) => ReactElement;
  readonly label: string;
}

/**
 * Slack's composer toolbar inventory for the rich text input
 * (docs.slack.dev/reference/block-kit/block-elements/rich-text-input-element).
 * Formatting runs through the editing surface's native rich-text commands;
 * link and code have no equivalent command, so their buttons stay visible
 * but disabled rather than pretending to work.
 */
const TOOLBAR_COMMANDS: readonly ToolbarCommand[] = [
  { command: "bold", icon: BoldIcon, label: "Bold" },
  { command: "italic", icon: ItalicIcon, label: "Italic" },
  { command: "strikeThrough", icon: StrikethroughIcon, label: "Strikethrough" },
  { command: undefined, icon: LinkIcon, label: "Link" },
  { command: "insertOrderedList", icon: ListOrderedIcon, label: "Ordered list" },
  { command: "insertUnorderedList", icon: ListIcon, label: "Bulleted list" },
  { command: undefined, icon: CodeIcon, label: "Code" },
];

/**
 * rich_text_input renders Slack's message composer: an editable rich-text
 * surface with the formatting toolbar underneath. Chrome geometry is
 * inferred pending a Builder/client harvest (baseline open questions).
 */
export function RichTextComposer({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  path = "element",
}: RichTextComposerProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const areaRef = useRef<HTMLDivElement | null>(null);
  const focusOnLoad = wantsInitialFocus(element);
  useEffect(() => {
    if (focusOnLoad) {
      areaRef.current?.focus();
    }
  }, [focusOnLoad]);

  const emit = (value: string): void => {
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        value,
        ...(blockId === undefined ? {} : { blockId }),
      });
    }
  };

  const runCommand = (command: string): void => {
    // execCommand is the only widely shipped rich-text command surface for
    // contenteditable; jsdom lacks it, so feature-detect instead of failing.
    const editingDocument: Document | undefined =
      typeof document === "undefined" ? undefined : document;
    if (typeof editingDocument?.execCommand === "function") {
      areaRef.current?.focus();
      editingDocument.execCommand(command);
      emit(areaRef.current?.textContent ?? "");
    }
  };

  const composerSx = stylex.props(styles.composer);
  return (
    <div
      {...composerSx}
      className={joinClassNames(composerSx.className, className)}
      data-element-type={element.type}
    >
      <div
        {...stylex.props(styles.composerArea)}
        aria-labelledby={ariaLabelledBy}
        aria-multiline="true"
        aria-placeholder={element.placeholder?.text}
        contentEditable
        onInput={(event) => {
          emit(event.currentTarget.textContent ?? "");
        }}
        ref={areaRef}
        role="textbox"
        suppressContentEditableWarning
      >
        {element.initial_value === undefined ? null : (
          <RichText block={element.initial_value} path={`${path}.initial_value`} />
        )}
      </div>
      <div {...stylex.props(styles.composerToolbar)} role="toolbar" aria-label="Formatting">
        {TOOLBAR_COMMANDS.map(({ command, icon: Icon, label }) => (
          <button
            {...stylex.props(
              styles.composerToolButton,
              command === undefined && styles.composerToolButtonDisabled,
            )}
            aria-label={label}
            disabled={command === undefined}
            key={label}
            onClick={
              command === undefined
                ? undefined
                : () => {
                    runCommand(command);
                  }
            }
            title={command === undefined ? `${label} is not interactive in this preview` : label}
            type="button"
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
    </div>
  );
}
