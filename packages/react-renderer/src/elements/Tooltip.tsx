import * as stylex from "@stylexjs/stylex";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { styles } from "../styles.js";

const TOOLTIP_DELAY_MS = 150;

export function useDelayedTooltip(hovered: boolean): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!hovered) {
      setShown(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setShown(true);
    }, TOOLTIP_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [hovered]);
  return shown;
}

export function TooltipBubble({ label }: { readonly label: string }): ReactElement {
  return (
    <span {...stylex.props(styles.tooltip)} data-popover="tooltip" role="tooltip">
      {label}
      <span {...stylex.props(styles.tooltipArrow)} aria-hidden="true" />
    </span>
  );
}

export function HoverTooltip({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}): ReactElement {
  const [hovered, setHovered] = useState(false);
  const shown = useDelayedTooltip(hovered);
  return (
    <span
      {...stylex.props(styles.tooltipHost)}
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
    >
      {children}
      {shown ? <TooltipBubble label={label} /> : null}
    </span>
  );
}
