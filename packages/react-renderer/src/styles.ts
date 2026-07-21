import * as stylex from "@stylexjs/stylex";
import { tokens } from "./tokens.stylex.js";

type StyleKey =
  | "accessory"
  | "accessoryImage"
  | "actions"
  | "alert"
  | "alertError"
  | "alertInfo"
  | "alertSuccess"
  | "alertWarning"
  | "block"
  | "bold"
  | "button"
  | "buttonDanger"
  | "buttonPrimary"
  | "card"
  | "cardActions"
  | "cardContent"
  | "cardHeading"
  | "cardHero"
  | "cardIcon"
  | "cardTitle"
  | "carousel"
  | "carouselCard"
  | "chart"
  | "chartBar"
  | "chartLegend"
  | "chartLegendItem"
  | "chartPlot"
  | "choice"
  | "choiceGroup"
  | "colorSwatch"
  | "container"
  | "containerBody"
  | "containerHeader"
  | "containerHeaderDivider"
  | "context"
  | "contextImage"
  | "contextText"
  | "divider"
  | "fields"
  | "file"
  | "heading"
  | "heading1"
  | "heading2"
  | "heading3"
  | "heading4"
  | "iconButton"
  | "image"
  | "inlineCode"
  | "input"
  | "inputBlock"
  | "inputLabel"
  | "italic"
  | "link"
  | "list"
  | "listBullet"
  | "listBulletAlternate"
  | "listBulletSquare"
  | "listOrdered"
  | "listOrderedAlpha"
  | "listOrderedRoman"
  | "markdown"
  | "mention"
  | "overflowButton"
  | "picker"
  | "pickerChevron"
  | "pickerIcon"
  | "plan"
  | "pre"
  | "quote"
  | "reference"
  | "required"
  | "richBorder"
  | "richSection"
  | "richText"
  | "root"
  | "section"
  | "sectionContent"
  | "select"
  | "smallText"
  | "strike"
  | "table"
  | "tableCell"
  | "tableCellWrapped"
  | "tableHeader"
  | "tableScroller"
  | "task"
  | "taskHeading"
  | "taskStatus"
  | "text"
  | "unhandled"
  | "underline"
  | "visuallyHidden";

export const styles: Readonly<Record<StyleKey, stylex.StyleXStyles>> = stylex.create({
  root: {
    backgroundColor: tokens.surface,
    color: tokens.text,
    display: "flex",
    flexDirection: "column",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    fontSynthesis: "weight style small-caps",
    lineHeight: tokens.lineHeight,
    maxWidth: "100%",
    minWidth: 0,
    overflowWrap: "break-word",
    paddingBlockEnd: tokens.space1,
    textRendering: "optimizeLegibility",
    WebkitFontSmoothing: "antialiased",
  },
  block: {
    marginBlockEnd: "-4px",
    minWidth: 0,
    paddingBlock: tokens.space1,
  },
  section: {
    alignItems: "flex-start",
    display: "flex",
    gap: tokens.space2,
    justifyContent: "space-between",
    marginBlockEnd: tokens.space1,
    marginBlockStart: tokens.space2,
    minWidth: 0,
  },
  sectionContent: {
    flexGrow: 1,
    minWidth: 0,
  },
  fields: {
    display: "grid",
    columnGap: tokens.space4,
    gridTemplateColumns: "repeat(2, minmax(0, calc(50% - 16px)))",
    rowGap: 0,
  },
  accessory: {
    flexShrink: 0,
    maxWidth: "40%",
  },
  text: {
    marginBlock: 0,
    whiteSpace: "pre-wrap",
  },
  smallText: {
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  bold: {
    fontWeight: 700,
  },
  italic: {
    fontStyle: "italic",
  },
  strike: {
    textDecorationLine: "line-through",
  },
  underline: {
    textDecorationLine: "underline",
  },
  inlineCode: {
    backgroundColor: tokens.inlineCodeSurface,
    borderColor: tokens.codeBorder,
    borderRadius: "3px",
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.codeText,
    fontFamily: tokens.monoFamily,
    fontSize: "12px",
    lineHeight: "18px",
    paddingBlockEnd: "1px",
    paddingBlockStart: "2px",
    paddingInline: "3px",
  },
  link: {
    color: {
      default: tokens.link,
      ":hover": tokens.linkHover,
    },
    textDecorationLine: {
      default: "none",
      ":hover": "underline",
    },
  },
  mention: {
    backgroundColor: tokens.mentionSurface,
    borderRadius: "3px",
    color: tokens.link,
    paddingInline: "2px",
  },
  colorSwatch: {
    borderColor: tokens.borderStrong,
    borderRadius: "3px",
    borderStyle: "solid",
    borderWidth: "1px",
    display: "inline-block",
    height: "12px",
    marginInlineEnd: tokens.space1,
    verticalAlign: "-1px",
    width: "12px",
  },
  richText: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space1,
  },
  richSection: {
    minHeight: tokens.lineHeight,
    whiteSpace: "pre-wrap",
  },
  list: {
    marginBlock: 0,
    paddingInlineStart: tokens.space6,
  },
  listBullet: {
    listStyleType: "disc",
  },
  listBulletAlternate: {
    listStyleType: "circle",
  },
  listBulletSquare: {
    listStyleType: "square",
  },
  listOrdered: {
    listStyleType: "decimal",
  },
  listOrderedAlpha: {
    listStyleType: "lower-alpha",
  },
  listOrderedRoman: {
    listStyleType: "lower-roman",
  },
  quote: {
    color: tokens.text,
    marginBlock: 0,
    marginInline: 0,
    paddingInlineStart: tokens.space3,
    whiteSpace: "pre-wrap",
  },
  richBorder: {
    borderInlineStartColor: tokens.borderStrong,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: "4px",
  },
  pre: {
    backgroundColor: tokens.codeSurface,
    borderColor: tokens.border,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    fontFamily: tokens.monoFamily,
    fontSize: "12px",
    lineHeight: "18px",
    marginBlock: 0,
    overflowX: "auto",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
    whiteSpace: "pre",
  },
  heading: {
    fontWeight: 900,
    marginBlock: tokens.space1,
  },
  heading1: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
  },
  heading2: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
  },
  heading3: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
  },
  heading4: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
  },
  divider: {
    borderBlockEndColor: tokens.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
    borderBlockStartStyle: "none",
    borderInlineStyle: "none",
    marginBlockEnd: tokens.space2,
    marginBlockStart: tokens.space1,
    marginInline: 0,
  },
  image: {
    borderRadius: tokens.radiusSmall,
    display: "block",
    height: "auto",
    maxHeight: "360px",
    maxWidth: "100%",
    objectFit: "contain",
  },
  accessoryImage: {
    borderRadius: tokens.radiusMedium,
    height: "88px",
    marginInlineStart: tokens.space1,
    objectFit: "cover",
    width: "88px",
  },
  context: {
    alignItems: "center",
    color: tokens.text,
    display: "flex",
    flexWrap: "wrap",
    fontSize: tokens.fontSize,
    gap: 0,
    lineHeight: tokens.lineHeight,
    marginBlock: tokens.space1,
    minHeight: tokens.lineHeight,
  },
  contextText: {
    color: tokens.contextText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    paddingInlineEnd: tokens.space4,
  },
  contextImage: {
    borderRadius: "2px",
    height: "20px",
    objectFit: "cover",
    width: "20px",
  },
  actions: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space2,
    marginBlockEnd: tokens.space2,
  },
  button: {
    alignItems: "center",
    backgroundColor: {
      default: tokens.surfaceRaised,
      ":hover": tokens.surfaceSunken,
    },
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    height: "28px",
    justifyContent: "center",
    lineHeight: "normal",
    maxWidth: "100%",
    paddingBlockEnd: "1px",
    paddingBlockStart: 0,
    paddingInline: tokens.space2,
    textDecorationLine: "none",
    whiteSpace: "nowrap",
  },
  buttonPrimary: {
    backgroundColor: {
      default: tokens.primary,
      ":hover": tokens.primaryHover,
    },
    borderWidth: 0,
    color: "#ffffff",
  },
  buttonDanger: {
    backgroundColor: {
      default: tokens.danger,
      ":hover": tokens.dangerHover,
    },
    borderColor: tokens.danger,
    color: "#ffffff",
  },
  overflowButton: {
    minWidth: "30px",
    paddingInline: "7px",
    width: "30px",
  },
  picker: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    fontWeight: 400,
    height: "28px",
    justifyContent: "flex-start",
    lineHeight: tokens.smallLineHeight,
    marginBlockEnd: tokens.space1,
    paddingInline: "28px",
    position: "relative",
    width: "195px",
  },
  pickerIcon: {
    color: tokens.contextText,
    fontSize: "12px",
    insetInlineStart: tokens.space2,
    position: "absolute",
  },
  pickerChevron: {
    color: tokens.contextText,
    insetInlineEnd: tokens.space2,
    position: "absolute",
  },
  iconButton: {
    borderRadius: tokens.radiusSmall,
    height: "32px",
    paddingInline: tokens.space2,
  },
  select: {
    appearance: "none",
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.borderStrong,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    fontFamily: tokens.fontFamily,
    fontSize: "14px",
    height: "36px",
    maxWidth: "100%",
    minWidth: "160px",
    paddingInline: tokens.space3,
  },
  choiceGroup: {
    borderStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
    margin: 0,
    padding: 0,
  },
  choice: {
    alignItems: "flex-start",
    display: "flex",
    gap: tokens.space2,
  },
  inputBlock: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space1,
  },
  inputLabel: {
    fontWeight: 700,
  },
  required: {
    color: tokens.danger,
    marginInlineStart: "2px",
  },
  input: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.borderStrong,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    minHeight: "36px",
    paddingBlock: "6px",
    paddingInline: tokens.space3,
    resize: "vertical",
    width: "100%",
  },
  tableScroller: {
    maxWidth: "100%",
    overflowX: "auto",
  },
  table: {
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: "14px",
    lineHeight: "20px",
    minWidth: "100%",
  },
  tableCell: {
    borderBlockEndColor: tokens.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "top",
    whiteSpace: "nowrap",
  },
  tableHeader: {
    backgroundColor: tokens.surfaceSunken,
    fontWeight: 700,
  },
  tableCellWrapped: {
    minWidth: "160px",
    whiteSpace: "normal",
  },
  card: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.border,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: tokens.shadow,
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    overflow: "hidden",
  },
  cardHero: {
    borderRadius: 0,
    maxHeight: "240px",
    objectFit: "cover",
    width: "100%",
  },
  cardContent: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space4,
  },
  cardHeading: {
    alignItems: "center",
    display: "flex",
    gap: tokens.space2,
  },
  cardIcon: {
    borderRadius: tokens.radiusSmall,
    height: "36px",
    objectFit: "cover",
    width: "36px",
  },
  cardTitle: {
    fontWeight: 700,
  },
  cardActions: {
    borderBlockStartColor: tokens.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
    display: "flex",
    gap: tokens.space2,
    justifyContent: "flex-end",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
  },
  carousel: {
    display: "flex",
    gap: tokens.space3,
    maxWidth: "100%",
    overflowX: "auto",
    paddingBlockEnd: tokens.space2,
    scrollSnapType: "x mandatory",
  },
  carouselCard: {
    flexBasis: "320px",
    flexGrow: 0,
    flexShrink: 0,
    scrollSnapAlign: "start",
  },
  alert: {
    alignItems: "flex-start",
    backgroundColor: tokens.surfaceSunken,
    borderColor: tokens.borderStrong,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    display: "flex",
    gap: tokens.space2,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space3,
  },
  alertInfo: {
    borderInlineStartColor: tokens.info,
    borderInlineStartWidth: "4px",
  },
  alertWarning: {
    borderInlineStartColor: tokens.warning,
    borderInlineStartWidth: "4px",
  },
  alertError: {
    borderInlineStartColor: tokens.danger,
    borderInlineStartWidth: "4px",
  },
  alertSuccess: {
    borderInlineStartColor: tokens.success,
    borderInlineStartWidth: "4px",
  },
  container: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.border,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    overflow: "hidden",
  },
  containerHeader: {
    alignItems: "center",
    display: "flex",
    gap: tokens.space2,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space4,
  },
  containerHeaderDivider: {
    borderBlockEndColor: tokens.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
  },
  containerBody: {
    display: "flex",
    flexDirection: "column",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space4,
  },
  task: {
    borderColor: tokens.border,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space3,
  },
  taskHeading: {
    alignItems: "center",
    display: "flex",
    fontWeight: 700,
    gap: tokens.space2,
  },
  taskStatus: {
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 700,
    lineHeight: "18px",
    paddingInline: tokens.space2,
    textTransform: "uppercase",
  },
  plan: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
  },
  file: {
    alignItems: "center",
    borderColor: tokens.border,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    display: "flex",
    gap: tokens.space3,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space3,
  },
  markdown: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
  },
  chart: {
    borderColor: tokens.border,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    display: "flex",
    flexDirection: "column",
    gap: tokens.space3,
    paddingBlock: tokens.space4,
    paddingInline: tokens.space4,
  },
  chartPlot: {
    alignItems: "flex-end",
    display: "flex",
    gap: tokens.space2,
    height: "180px",
  },
  chartBar: {
    backgroundColor: tokens.info,
    borderStartEndRadius: tokens.radiusSmall,
    borderStartStartRadius: tokens.radiusSmall,
    flexGrow: 1,
    minHeight: "2px",
  },
  chartLegend: {
    display: "flex",
    flexWrap: "wrap",
    fontSize: tokens.smallFontSize,
    gap: tokens.space3,
  },
  chartLegendItem: {
    alignItems: "center",
    display: "flex",
    gap: tokens.space1,
  },
  reference: {
    backgroundColor: tokens.selectionSurface,
    borderRadius: "3px",
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    paddingInline: tokens.space1,
  },
  unhandled: {
    backgroundColor: tokens.surfaceSunken,
    borderColor: tokens.border,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
  },
  visuallyHidden: {
    clip: "rect(0 0 0 0)",
    clipPath: "inset(50%)",
    height: "1px",
    overflow: "hidden",
    position: "absolute",
    whiteSpace: "nowrap",
    width: "1px",
  },
});

export function joinClassNames(
  generated: string | undefined,
  supplied: string | undefined,
): string | undefined {
  if (generated === undefined) {
    return supplied;
  }
  if (supplied === undefined || supplied.length === 0) {
    return generated;
  }
  return `${generated} ${supplied}`;
}
