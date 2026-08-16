import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { discriminator, fallbackLabel, imageAccessibleName } from "../runtime.js";
import { joinClassNames, styles } from "../styles.js";

export function UnhandledElement(props: {
  readonly as?: "div" | "span" | undefined;
  readonly category?: string | undefined;
  readonly className?: string | undefined;
  readonly element: unknown;
}): ReactElement {
  const { as: Element = "span", category = "Block Kit element", className, element } = props;
  const sx = stylex.props(styles.unhandled);
  const imageName = imageAccessibleName(element);
  return (
    <Element
      {...sx}
      aria-label={imageName}
      className={joinClassNames(sx.className, className)}
      data-unhandled-element={discriminator(element) ?? "unknown"}
      role={imageName === undefined ? undefined : "img"}
    >
      {imageName ?? fallbackLabel(element, category)}
    </Element>
  );
}
