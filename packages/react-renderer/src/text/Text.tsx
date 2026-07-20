import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { joinClassNames, styles } from "../styles.js";
import type { TextObjectData } from "../types.js";
import { assertTextObjectData } from "../validation.js";
import { Mrkdwn } from "./Mrkdwn.js";

export interface TextProps {
  readonly className?: string | undefined;
  readonly maxLength?: number | undefined;
  readonly path?: string | undefined;
  readonly text: TextObjectData;
}

export function Text({ className, maxLength, path = "text", text }: TextProps): ReactElement {
  assertTextObjectData(text, path, maxLength);
  if (text.type === "mrkdwn") {
    return <Mrkdwn className={className} text={text.text} />;
  }
  const sx = stylex.props(styles.text);
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      {text.text}
    </div>
  );
}
