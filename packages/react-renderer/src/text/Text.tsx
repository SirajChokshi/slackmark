import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { discriminator, fallbackLabel, isRecord } from "../runtime.js";
import { joinClassNames, styles } from "../styles.js";
import type { TextObjectData } from "../types.js";
import { Mrkdwn } from "./Mrkdwn.js";

export interface TextProps {
  readonly className?: string | undefined;
  readonly maxLength?: number | undefined;
  readonly path?: string | undefined;
  readonly text: TextObjectData;
}

export function Text({ className, text }: TextProps): ReactElement {
  const value: unknown = text;
  const content =
    isRecord(value) && typeof value["text"] === "string"
      ? value["text"]
      : fallbackLabel(value, "text");
  if (discriminator(value) === "mrkdwn") {
    return <Mrkdwn className={className} text={content} />;
  }
  const sx = stylex.props(styles.text);
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      {content}
    </div>
  );
}
