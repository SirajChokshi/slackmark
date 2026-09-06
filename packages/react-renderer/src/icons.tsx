/**
 * Inline Slack-UI icon glyphs, vendored from Lucide (https://lucide.dev),
 * lucide-static v1.25.0 — copied as inline SVG so the package adds no
 * dependency. Geometry (viewBox 0 0 24 24, stroke-width 2, round caps and
 * joins) is preserved verbatim; color always flows through `currentColor`
 * so theme tokens color the glyphs in both themes. Every icon is decorative
 * (`aria-hidden`): the hosting control carries the accessible name.
 *
 * Default size is 16px; call sites pass measured sizes where the Builder
 * captures establish one (docs/slack-style-baseline.md, "Control icon
 * glyphs").
 *
 * ISC License
 *
 * Copyright (c) 2026, Lucide Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";

export interface IconProps {
  readonly size?: number | undefined;
}

const iconStyles = stylex.create({
  icon: {
    display: "block",
    flexShrink: 0,
  },
});

interface IconSvgProps {
  readonly children: ReactNode;
  /** "none" for stroked glyphs; "currentColor" for solid ones (play). */
  readonly fill?: "currentColor" | "none" | undefined;
  /** Lucide source icon name, exposed as data-icon for tests and debugging. */
  readonly name: string;
  readonly size: number;
  /** Lucide's 2-unit stroke by default; Slack's composer glyphs are lighter. */
  readonly strokeWidth?: number | undefined;
}

function IconSvg({
  children,
  fill = "none",
  name,
  size,
  strokeWidth = 2,
}: IconSvgProps): ReactElement {
  return (
    <svg
      {...stylex.props(iconStyles.icon)}
      aria-hidden="true"
      data-icon={name}
      fill={fill}
      focusable="false"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/**
 * Slack's date-picker calendar (measured from the Builder golden): a wide
 * ringless frame with a solid header rule and a 2/3/3 day-dot grid.
 */
export function CalendarIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="calendar" size={size}>
      <rect width="20" height="18.5" x="2" y="2.5" rx="3" />
      <path d="M2 6.75h20" strokeWidth={1.5} />
      <path d="M13.25 11h.01" />
      <path d="M17.75 11h.01" />
      <path d="M8.75 14.25h.01" />
      <path d="M13.25 14.25h.01" />
      <path d="M17.75 14.25h.01" />
      <path d="M8.75 17.5h.01" />
      <path d="M13.25 17.5h.01" />
      <path d="M17.75 17.5h.01" />
    </IconSvg>
  );
}

/**
 * Slack's legacy filled caret (image and video captions): our own artwork
 * standing in for the "Slack v2" icon-font glyph. A 7x4px triangle at 15px,
 * whose top edge sits 0.3px above the box's centre line so it lands on the
 * glyph's measured row when the box is pixel-snapped (see styles.ts,
 * `imageBlockToggleGlyph`).
 */
export function CaretDownIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg fill="currentColor" name="caret-down" size={size}>
      <path d="M6.4 8.32h11.2L12 14.72z" stroke="none" />
    </IconSvg>
  );
}

/**
 * The collapsed counterpart of `CaretDownIcon`: Slack swaps in its
 * `caret-right` glyph rather than rotating, so this is the same 4x7px triangle
 * turned to point right and centred on the glyph's measured box.
 */
export function CaretRightIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg fill="currentColor" name="caret-right" size={size}>
      <path d="M8.8 6.24v11.2L15.2 11.84z" stroke="none" />
    </IconSvg>
  );
}

export function ChevronDownIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="chevron-down" size={size}>
      <path d="m6 9 6 6 6-6" />
    </IconSvg>
  );
}

export function ChevronsLeftIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="chevrons-left" size={size}>
      <path d="m11 17-5-5 5-5" />
      <path d="m18 17-5-5 5-5" />
    </IconSvg>
  );
}

export function ChevronsRightIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="chevrons-right" size={size}>
      <path d="m6 17 5-5-5-5" />
      <path d="m13 17 5-5-5-5" />
    </IconSvg>
  );
}

export function ChevronLeftIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="chevron-left" size={size}>
      <path d="m15 18-6-6 6-6" />
    </IconSvg>
  );
}

export function ChevronRightIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="chevron-right" size={size}>
      <path d="m9 18 6-6-6-6" />
    </IconSvg>
  );
}

/** Task-list check (Builder golden): a 6x5.5px mark with a 1.5px stroke in a 14px box. */
export function ArrowDownIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="arrow-down" size={size}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </IconSvg>
  );
}

export function ArrowUpIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="arrow-up" size={size}>
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </IconSvg>
  );
}

export function CheckIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="check" size={size}>
      <path d="m5.5 12 4.5 4.5L16.5 7" strokeWidth={2.6} />
    </IconSvg>
  );
}

export function CircleIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="circle" size={size}>
      <circle cx="12" cy="12" r="10" />
    </IconSvg>
  );
}

/**
 * Copy glyph composed like Slack's (front sheet top-left, back sheet
 * bottom-right) so the two panels overlap the same way in the code header.
 */
export function CopyIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="copy" size={size}>
      <rect height="14" rx="2" ry="2" width="14" x="2" y="2" />
      <path d="M20 8c1.1 0 2 .9 2 2v10c0 1.1-.9 2-2 2H10c-1.1 0-2-.9-2-2" />
    </IconSvg>
  );
}

export function CircleAlertIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="circle-alert" size={size}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </IconSvg>
  );
}

/** Slack's completed-task glyph: a filled disc carrying a check. */
export function CircleCheckFilledIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="circle-check-filled" size={size}>
      <circle cx="12" cy="12" r="11" fill="currentColor" stroke="none" />
      <path d="m7.5 12.5 3 3 6-7" stroke="#ffffff" strokeWidth={2.6} />
    </IconSvg>
  );
}

export function CircleCheckIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="circle-check" size={size}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </IconSvg>
  );
}

/** Slack's time-picker clock reads quarter past (Builder golden), not Lucide's 12:20. */
export function ClockIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="clock" size={size}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v5h5" />
    </IconSvg>
  );
}

export function DownloadIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="download" size={size}>
      <path d="M12 15V3" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
    </IconSvg>
  );
}

export function EllipsisIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="ellipsis" size={size}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </IconSvg>
  );
}

export function EllipsisVerticalIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="ellipsis-vertical" size={size}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="12" cy="5" r="1" />
      <circle cx="12" cy="19" r="1" />
    </IconSvg>
  );
}

export function ExpandIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="expand" size={size}>
      <path d="m15 15 6 6" />
      <path d="m15 9 6-6" />
      <path d="M21 16v5h-5" />
      <path d="M21 8V3h-5" />
      <path d="M3 16v5h5" />
      <path d="m3 21 6-6" />
      <path d="M3 8V3h5" />
      <path d="M9 9 3 3" />
    </IconSvg>
  );
}

export function ImageIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="image" size={size}>
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </IconSvg>
  );
}

export function InfoIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="info" size={size}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </IconSvg>
  );
}

/**
 * Slack's URL-input chain link (Builder golden): a compact 10x11px ink box,
 * so the standard link glyph is scaled down inside the 24 grid while the
 * group stroke keeps the rendered 1.33px stroke weight.
 */
export function LinkIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="link" size={size}>
      <g strokeWidth={2.35} transform="translate(2.8 3.3) scale(0.85)">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 1 0 7.07 7.07l1.71-1.71" />
      </g>
    </IconSvg>
  );
}

export function LoaderCircleIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="loader-circle" size={size}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </IconSvg>
  );
}

/** Slack's email-input envelope (Builder golden): a wide 12x9px ink box. */
export function MailIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="mail" size={size}>
      <rect width="16" height="11.5" x="4" y="6.25" rx="1.8" />
      <path d="m19.4 7.6-6.39 4.06a2 2 0 0 1-2.02 0L4.6 7.6" />
    </IconSvg>
  );
}

/** Slack's open-in-window glyph: a window with an arrow leaving its corner. */
export function OpenInWindowIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="open-in-window" size={size}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </IconSvg>
  );
}

export function FileTextIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="file-text" size={size}>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </IconSvg>
  );
}

/** The list-record entity chip glyph (a 2px stroke, unlike the composer's). */
export function ListRecordIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="list-record" size={size}>
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
      <path d="M3 6h.01" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M8 6h13" />
    </IconSvg>
  );
}

export function MessageSquareIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="message-square" size={size}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </IconSvg>
  );
}

export function NotebookTextIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="notebook-text" size={size}>
      <path d="M2 6h4" />
      <path d="M2 10h4" />
      <path d="M2 14h4" />
      <path d="M2 18h4" />
      <rect height="20" rx="2" width="16" x="4" y="2" />
      <path d="M9.5 8h5" />
      <path d="M9.5 12H16" />
      <path d="M9.5 16H14" />
    </IconSvg>
  );
}

export function PackageIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="package" size={size}>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12" />
      <path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" />
      <path d="m7.5 4.27 9 5.15" />
    </IconSvg>
  );
}

export function PaperclipIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="paperclip" size={size}>
      <path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551" />
    </IconSvg>
  );
}

/**
 * Slack's filled play glyph (video poster controls): our own artwork for the
 * "Slack v2" icon-font glyph, a 13x14px triangle with 1.5px rounded corners
 * (drawn by the round-joined stroke) sitting just right of centre in a 20px box.
 */
export function PlayIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg fill="currentColor" name="play" size={size}>
      <path d="M6.42 5.82L18.48 10.33L6.42 18.84z" strokeWidth={3.6} />
    </IconSvg>
  );
}

function RocketIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="rocket" size={size}>
      <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09" />
      <path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z" />
      <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05" />
    </IconSvg>
  );
}

export function SearchIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="search" size={size}>
      <path d="m21 21-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </IconSvg>
  );
}

/**
 * Slack's octothorpe mark, shown by default-level alerts (Builder golden).
 * Official 122.8-unit brand geometry scaled onto the 24 grid; drawn as fills,
 * so the shared stroke is disabled to keep the lozenge gaps crisp.
 */
export function SlackMarkIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg fill="currentColor" name="slack-mark" size={size}>
      <g stroke="none">
        <path d="M5.04 15.17c0 1.39-1.13 2.52-2.52 2.52S0 16.55 0 15.17s1.13-2.52 2.52-2.52h2.52v2.52z" />
        <path d="M6.31 15.17c0-1.39 1.13-2.52 2.52-2.52s2.52 1.13 2.52 2.52v6.31c0 1.39-1.13 2.52-2.52 2.52s-2.52-1.13-2.52-2.52V15.17z" />
        <path d="M8.83 5.04c-1.39 0-2.52-1.13-2.52-2.52S7.45 0 8.83 0s2.52 1.13 2.52 2.52v2.52H8.83z" />
        <path d="M8.83 6.31c1.39 0 2.52 1.13 2.52 2.52s-1.13 2.52-2.52 2.52H2.52C1.13 11.36 0 10.22 0 8.83s1.13-2.52 2.52-2.52h6.31z" />
        <path d="M18.96 8.83c0-1.39 1.13-2.52 2.52-2.52s2.52 1.13 2.52 2.52-1.13 2.52-2.52 2.52h-2.52V8.83z" />
        <path d="M17.69 8.83c0 1.39-1.13 2.52-2.52 2.52s-2.52-1.13-2.52-2.52V2.52C12.65 1.13 13.78 0 15.17 0s2.52 1.13 2.52 2.52v6.31z" />
        <path d="M15.17 18.96c1.39 0 2.52 1.13 2.52 2.52s-1.13 2.52-2.52 2.52-2.52-1.13-2.52-2.52v-2.52h2.52z" />
        <path d="M15.17 17.69c-1.39 0-2.52-1.13-2.52-2.52s1.13-2.52 2.52-2.52h6.31c1.39 0 2.52 1.13 2.52 2.52s-1.13 2.52-2.52 2.52h-6.31z" />
      </g>
    </IconSvg>
  );
}

export function WorkflowIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="workflow" size={size}>
      <rect height="8" rx="2" width="8" x="3" y="3" />
      <path d="M7 11v4a2 2 0 0 0 2 2h4" />
      <rect height="8" rx="2" width="8" x="13" y="13" />
    </IconSvg>
  );
}

export function ThumbsDownIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="thumbs-down" size={size}>
      <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
      <path d="M17 14V2" />
    </IconSvg>
  );
}

export function ThumbsUpIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="thumbs-up" size={size}>
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
      <path d="M7 10v12" />
    </IconSvg>
  );
}

function TrashIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="trash-2" size={size}>
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </IconSvg>
  );
}

function LaptopIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="laptop" size={size}>
      <path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16" />
    </IconSvg>
  );
}

function ReceiptIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="receipt" size={size}>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
      <path d="M12 17.5v-11" />
    </IconSvg>
  );
}

/** Multi-select token remove glyph (Builder: 12px ink in an 18px slot). */
/** Rich text composer toolbar glyphs (Lucide bold, italic, underline, strikethrough, list-ordered, list, text-quote, code, square-code, case-sensitive, smile, file-up). */
export function BoldIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="bold" size={size} strokeWidth={1.5}>
      <path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />
    </IconSvg>
  );
}

export function ItalicIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="italic" size={size} strokeWidth={1.5}>
      <line x1="19" x2="10" y1="4" y2="4" />
      <line x1="14" x2="5" y1="20" y2="20" />
      <line x1="15" x2="9" y1="4" y2="20" />
    </IconSvg>
  );
}

export function UnderlineIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="underline" size={size} strokeWidth={1.5}>
      <path d="M6 4v6a6 6 0 0 0 12 0V4" />
      <line x1="4" x2="20" y1="20" y2="20" />
    </IconSvg>
  );
}

export function StrikethroughIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="strikethrough" size={size} strokeWidth={1.5}>
      <path d="M16 4H9a3 3 0 0 0-2.83 4" />
      <path d="M14 12a4 4 0 0 1 0 8H6" />
      <line x1="4" x2="20" y1="12" y2="12" />
    </IconSvg>
  );
}

export function ListOrderedIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="list-ordered" size={size} strokeWidth={1.5}>
      <path d="M10 12h11" />
      <path d="M10 18h11" />
      <path d="M10 6h11" />
      <path d="M4 10h2" />
      <path d="M4 6h1v4" />
      <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
    </IconSvg>
  );
}

export function ListIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="list" size={size} strokeWidth={1.5}>
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
      <path d="M3 6h.01" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M8 6h13" />
    </IconSvg>
  );
}

export function TextQuoteIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="text-quote" size={size} strokeWidth={1.5}>
      <path d="M17 6H3" />
      <path d="M21 12H8" />
      <path d="M21 18H8" />
      <path d="M3 12v6" />
    </IconSvg>
  );
}

export function CodeIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="code" size={size} strokeWidth={1.5}>
      <path d="m16 18 6-6-6-6" />
      <path d="m8 6-6 6 6 6" />
    </IconSvg>
  );
}

export function CodeBlockIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="code-block" size={size} strokeWidth={1.5}>
      <path d="m10 9-3 3 3 3" />
      <path d="m14 15 3-3-3-3" />
      <rect x="3" y="3" width="18" height="18" rx="2" />
    </IconSvg>
  );
}

export function FormattingIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="formatting" size={size} strokeWidth={1.5}>
      <path d="m3 15 4-8 4 8" />
      <path d="M4 13h6" />
      <circle cx="18" cy="12" r="3" />
      <path d="M21 9v6" />
    </IconSvg>
  );
}

export function SmileIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="smile" size={size} strokeWidth={1.5}>
      <circle cx="12" cy="12" r="10" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <line x1="9" x2="9.01" y1="9" y2="9" />
      <line x1="15" x2="15.01" y1="9" y2="9" />
    </IconSvg>
  );
}

export function UploadIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="file-upload" size={size}>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M12 12v6" />
      <path d="m15 15-3-3-3 3" />
    </IconSvg>
  );
}

export function XIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="x" size={size}>
      <path d="M19 5 5 19" />
      <path d="m5 5 14 14" />
    </IconSvg>
  );
}

export function TriangleAlertIcon({ size = 16 }: IconProps): ReactElement {
  return (
    <IconSvg name="triangle-alert" size={size}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </IconSvg>
  );
}

/**
 * Slack icon names → glyph components, shared by `icon_button` elements and
 * card `slack_icon` fields (both reference Slack's internal icon set).
 * Slack documents only "trash" for icon_button
 * (docs.slack.dev/reference/block-kit/block-elements/icon-button-element);
 * the other single-word names are self-describing aliases onto glyphs this
 * module already ships. Unknown names keep each host's existing fallback.
 */
const SLACK_ICON_COMPONENTS: Readonly<Record<string, (props: IconProps) => ReactElement>> = {
  calendar: CalendarIcon,
  computer: LaptopIcon,
  ellipsis: EllipsisIcon,
  play: PlayIcon,
  receipt: ReceiptIcon,
  rocket: RocketIcon,
  search: SearchIcon,
  trash: TrashIcon,
};

export function getSlackIconComponent(
  name: unknown,
): ((props: IconProps) => ReactElement) | undefined {
  return typeof name === "string" && Object.hasOwn(SLACK_ICON_COMPONENTS, name)
    ? SLACK_ICON_COMPONENTS[name]
    : undefined;
}
