import * as stylex from "@stylexjs/stylex";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { styles } from "../styles.js";

/**
 * Slack shows a control's tooltip this long after the pointer arrives
 * (measured in the Builder 2026-09-06: absent at 100ms, present by 150ms for
 * icon buttons and by 300ms for images).
 */
const TOOLTIP_DELAY_MS = 150;

/** Delays a boolean by the tooltip delay while `hovered` stays true. */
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

/**
 * Slack's tooltip (measured 2026-09-06): 13px/700 on the inverse surface,
 * 8px/12px padding, radius 8, at most 200px wide, centred 8px above its
 * anchor with a 9px diamond arrow straddling its bottom edge.
 */
export function TooltipBubble({ label }: { readonly label: string }): ReactElement {
  return (
    <span {...stylex.props(styles.tooltip)} data-popover="tooltip" role="tooltip">
      {label}
      <span {...stylex.props(styles.tooltipArrow)} aria-hidden="true" />
    </span>
  );
}

export interface HoverTooltipProps {
  readonly children: ReactNode;
  readonly label: string;
}

/** Wraps a control and shows `label` above it after Slack's hover delay. */
export function HoverTooltip({ children, label }: HoverTooltipProps): ReactElement {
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
