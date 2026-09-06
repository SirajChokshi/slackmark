import * as stylex from "@stylexjs/stylex";
import { tokens } from "./tokens.stylex.js";

type StyleKey =
  | "accessory"
  | "accessoryImage"
  | "actions"
  | "alert"
  | "alertError"
  | "alertIcon"
  | "alertIconError"
  | "alertIconInfo"
  | "alertIconSuccess"
  | "alertIconWarning"
  | "alertInfo"
  | "alertSuccess"
  | "alertWarning"
  | "block"
  | "bold"
  | "button"
  | "buttonCompact"
  | "buttonDanger"
  | "buttonPrimary"
  | "card"
  | "cardActions"
  | "cardContent"
  | "cardHeading"
  | "cardHero"
  | "cardIcon"
  | "cardIconSlot"
  | "cardStandalone"
  | "cardSubtext"
  | "cardSubtitle"
  | "cardTitle"
  | "carousel"
  | "carouselCard"
  | "carouselFrame"
  | "broadcastMention"
  | "carouselNav"
  | "carouselNavNext"
  | "carouselNavPrev"
  | "chartAreaFallbackFill"
  | "chartAreaFill"
  | "chartCanvas"
  | "chartCard"
  | "chartContent"
  | "chartGridline"
  | "chartLegend"
  | "chartLegendCartesian"
  | "chartLegendItem"
  | "chartLegendSwatch"
  | "chartLinePath"
  | "chartPlotArea"
  | "chartScroller"
  | "chartSvg"
  | "chartTickText"
  | "chartTitle"
  | "chartXAxisLabel"
  | "chartYAxisLabel"
  | "chartYAxisLabelText"
  | "choice"
  | "choiceCheckbox"
  | "choiceGroup"
  | "choiceRadio"
  | "codePanel"
  | "codePanelCopy"
  | "codePanelHeader"
  | "codePanelLanguage"
  | "codePanelPre"
  | "codePanelRichText"
  | "colorSwatch"
  | "container"
  | "containerBody"
  | "containerChevron"
  | "containerHeader"
  | "containerHeaderDivider"
  | "context"
  | "contextActionButton"
  | "contextActions"
  | "contextElement"
  | "contextImage"
  | "contextText"
  | "dataTable"
  | "dataTableBand"
  | "dataTableBandUnpaginated"
  | "dataTableFilter"
  | "dataTableFilterIcon"
  | "dataTableFilterInput"
  | "dataTableHeaderBar"
  | "dataTableIconButton"
  | "dataTablePageButton"
  | "dataTablePageButtonActive"
  | "dataTablePageChevron"
  | "dataTablePagination"
  | "dataTableRadiusBottomEnd"
  | "dataTableRadiusBottomStart"
  | "dataTableRadiusTopEnd"
  | "dataTableRadiusTopStart"
  | "dataTableTable"
  | "dataTableTd"
  | "dataTableTh"
  | "dataTableTitle"
  | "dateTimeColumn"
  | "dateTimeNote"
  | "dateTimeRow"
  | "divider"
  | "fields"
  | "fieldsAfterText"
  | "file"
  | "heading"
  | "heading1"
  | "heading2"
  | "heading3"
  | "heading4"
  | "iconSlot"
  | "image"
  | "imagePlaceholder"
  | "inlineCode"
  | "input"
  | "inputBlock"
  | "inputIcon"
  | "inputIconWrap"
  | "inputLabel"
  | "inputMultiline"
  | "inputWithIcon"
  | "italic"
  | "link"
  | "list"
  | "listBullet"
  | "listBulletAlternate"
  | "listBulletSquare"
  | "listItemBullet"
  | "listItemOrdered"
  | "listItemTask"
  | "listOrdered"
  | "listOrderedAlpha"
  | "listOrderedRoman"
  | "listParagraphLoose"
  | "listTaskCheckbox"
  | "listTaskContent"
  | "listTaskDone"
  | "markdown"
  | "mdBlockGap"
  | "mdHeadingFirst"
  | "mention"
  | "overflowButton"
  | "picker"
  | "pickerChevron"
  | "pickerChevronLarge"
  | "pickerChevronLargeTime"
  | "pickerIcon"
  | "pickerIconLarge"
  | "pickerLarge"
  | "pickerTime"
  | "pieSlice"
  | "plan"
  | "pre"
  | "quote"
  | "reference"
  | "richBorder"
  | "richSection"
  | "richSectionCompact"
  | "richText"
  | "richTextCompact"
  | "root"
  | "rootDark"
  | "rootLight"
  | "section"
  | "sectionContent"
  | "select"
  | "selectChevron"
  | "selectMulti"
  | "selectPlaceholder"
  | "selectSingle"
  | "selectWrap"
  | "smallText"
  | "strike"
  | "table"
  | "tableCell"
  | "tableCellLastColumn"
  | "tableCellLastRow"
  | "tableCellWrapped"
  | "tableHeader"
  | "tableScroller"
  | "taskCheckboxBox"
  | "taskCheckboxBoxChecked"
  | "text"
  | "toggleBar"
  | "toggleBarCaret"
  | "toggleBarContent"
  | "planTaskContent"
  | "planTaskCaret"
  | "planTaskTitle"
  | "planTaskHeaderButton"
  | "planTaskHeader"
  | "planTaskBodyFirst"
  | "planTaskBody"
  | "planTaskSpinner"
  | "planTaskDotDone"
  | "planTaskDot"
  | "planTaskIcon"
  | "planTaskLineTail"
  | "planTaskLineFirst"
  | "planTaskLine"
  | "planTaskIndicator"
  | "planTask"
  | "taskSources"
  | "taskContentSources"
  | "taskContentSection"
  | "toggleBarButton"
  | "toggleBarHost"
  | "toggleBarIcon"
  | "toggleBarIconComplete"
  | "toggleBarIconSpinner"
  | "toggleBarStatic"
  | "toggleBarTitle"
  | "toggleBarTitleText"
  | "unhandled"
  | "underline"
  | "videoPlayBadge"
  | "videoThumbnail"
  | "visuallyHidden";

export const styles: Readonly<Record<StyleKey, stylex.StyleXStyles>> = stylex.create({
  root: {
    backgroundColor: tokens.surface,
    color: tokens.text,
    display: "flex",
    flexDirection: "column",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    fontSynthesis: "none",
    lineHeight: tokens.lineHeight,
    maxWidth: "100%",
    minWidth: 0,
    overflowWrap: "break-word",
    paddingBlockEnd: tokens.space1,
    textRendering: "optimizeLegibility",
    WebkitFontSmoothing: "antialiased",
  },
  // Native widgets (scrollbars, form controls) must follow the active theme.
  rootLight: {
    colorScheme: "light",
  },
  rootDark: {
    colorScheme: "dark",
  },
  block: {
    // Slack's drag wrapper is padding 4px 0 / margin -4px 0. The root is a
    // column flex, so item margins do not collapse — the end-only -4px keeps
    // the measured 4px inter-block gap while the first block keeps its full
    // 4px start padding (every Builder golden opens with that offset).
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
  // Slack docs: fields render in a compact two-column grid. The text-layout
  // golden puts the second column at exactly 50% of the section width with
  // no column gap, and stacks field rows with no row gap (consecutive rows
  // sit 44px apart, one 2x22px cell with zero gap).
  fields: {
    display: "grid",
    columnGap: 0,
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    rowGap: 0,
  },
  fieldsAfterText: {
    marginBlockStart: tokens.space2,
  },
  // Section accessory wrapper measured at margin 0 0 4px 8px (the 8px inline
  // gap comes from the section's flex gap).
  accessory: {
    flexShrink: 0,
    marginBlockEnd: tokens.space1,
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
  // Builder golden (rich-inline): broadcast mentions are bold on the yellow
  // broadcast surface, unlike the blue entity mentions.
  broadcastMention: {
    backgroundColor: tokens.broadcastSurface,
    borderRadius: "3px",
    color: tokens.broadcastText,
    fontWeight: 700,
    paddingInline: "2px",
  },
  // Measured: 13px outer box (11px fill in a 1px context-gray ring), sitting
  // 4px after the hex text and 1px under the baseline.
  colorSwatch: {
    borderColor: tokens.contextText,
    borderRadius: "3px",
    borderStyle: "solid",
    borderWidth: "1px",
    display: "inline-block",
    height: "13px",
    marginInlineStart: tokens.space1,
    verticalAlign: "-1px",
    width: "13px",
  },
  richText: {
    display: "block",
  },
  richSection: {
    minHeight: tokens.lineHeight,
    whiteSpace: "pre-wrap",
  },
  // Task details (Slack's agent blocks) run at 13px on a 19.07px line.
  richTextCompact: {
    fontSize: tokens.smallFontSize,
    lineHeight: "19.0668px",
  },
  richSectionCompact: {
    minHeight: "19.0668px",
  },
  // Slack list geometry (measured): lists carry no padding; each bullet item
  // indents 28px, each ordered item 20px margin + 8px padding. Slack draws
  // bullet glyphs with a private icon font inside an inline-block ::before
  // (22px × 15px, margin 0 6px 0 -28px); the gradients below reproduce the
  // measured disc/ring/square geometry without shipping that font.
  list: {
    marginBlock: 0,
    paddingInlineStart: 0,
  },
  listItemBullet: {
    "::before": {
      backgroundRepeat: "no-repeat",
      content: '""',
      display: "inline-block",
      height: "15px",
      marginBottom: 0,
      marginLeft: "-28px",
      marginRight: "6px",
      marginTop: 0,
      width: "22px",
    },
    listStyleType: "none",
    marginInlineStart: "28px",
  },
  listItemOrdered: {
    marginInlineStart: tokens.space5,
    paddingInlineStart: tokens.space2,
  },
  // Markdown task items: checkbox replaces the bullet glyph. Flex rows the
  // checkbox slot beside an inline Mrkdwn label; the slot mirrors
  // listItemBullet's ::before gutter (22×15, −28px start + 6px end).
  listItemTask: {
    alignItems: "flex-start",
    display: "flex",
    listStyleType: "none",
    marginInlineStart: "28px",
  },
  listTaskCheckbox: {
    alignItems: "center",
    display: "inline-flex",
    flexShrink: 0,
    height: "14px",
    justifyContent: "center",
    marginBlockEnd: 0,
    marginBlockStart: "4px",
    marginInlineEnd: "5px",
    marginInlineStart: "-27px",
    position: "relative",
    width: "22px",
  },
  // Builder golden (markdown): 14px box, 1.5px ring at 75% body ink, 4px
  // radius; checked floods the box with the body color under a surface check.
  taskCheckboxBox: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderColor: tokens.checkboxBorder,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1.5px",
    color: tokens.surface,
    display: "inline-flex",
    height: "14px",
    justifyContent: "center",
    width: "14px",
  },
  taskCheckboxBoxChecked: {
    backgroundColor: tokens.text,
    borderColor: tokens.text,
  },
  listTaskDone: {
    textDecorationLine: "line-through",
  },
  listBullet: {
    "::before": {
      backgroundImage: "radial-gradient(circle closest-side, currentColor 96%, transparent)",
      backgroundPosition: "50% 79%",
      backgroundSize: "6.5px 6.5px",
    },
  },
  listBulletAlternate: {
    "::before": {
      backgroundImage:
        "radial-gradient(circle closest-side, transparent 56%, currentColor 64%, currentColor 94%, transparent)",
      backgroundPosition: "50% 83%",
      backgroundSize: "7.5px 7.5px",
    },
  },
  listBulletSquare: {
    "::before": {
      backgroundImage: "linear-gradient(currentColor, currentColor)",
      backgroundPosition: "50% 81%",
      backgroundSize: "7px 7px",
    },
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
  listParagraphLoose: {
    marginBlockEnd: tokens.space2,
  },
  listTaskContent: {
    flexGrow: 1,
    minWidth: 0,
  },
  // Slack quotes draw a rounded 4px bar as a ::before overlay, not a border.
  quote: {
    "::before": {
      backgroundColor: tokens.quoteBar,
      borderRadius: tokens.radiusMedium,
      content: '""',
      insetBlockEnd: 0,
      insetBlockStart: 0,
      insetInlineStart: 0,
      position: "absolute",
      width: "4px",
    },
    color: tokens.text,
    marginBlock: tokens.space1,
    marginInline: 0,
    paddingInlineStart: tokens.space4,
    position: "relative",
    whiteSpace: "pre-wrap",
  },
  richBorder: {
    borderInlineStartColor: tokens.borderStrong,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: "4px",
  },
  pre: {
    backgroundColor: tokens.inlineCodeSurface,
    borderColor: tokens.codeBorder,
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    fontFamily: tokens.monoFamily,
    fontSize: "12px",
    lineHeight: "18px",
    marginBlock: tokens.space1,
    overflowX: "auto",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space2,
    tabSize: "4",
    whiteSpace: "pre",
  },
  // Markdown code panel (Builder golden): sunken 12px-radius well, 12px
  // block padding on an 8px inline inset, a bold 12px language label with
  // the copy affordance across the header, then the code itself.
  codePanel: {
    backgroundColor: tokens.surfaceSunken,
    borderRadius: tokens.radiusLarge,
    marginBlockEnd: tokens.space3,
    marginBlockStart: tokens.space4,
    // Golden: 12px above the header, 15px below the last code line.
    paddingBlockEnd: "15px",
    paddingBlockStart: tokens.space3,
    paddingInline: tokens.space2,
  },
  // Rich text preformatted panels sit 16px above the following content
  // (rich-containers golden); markdown fences keep the default 12px.
  codePanelRichText: {
    marginBlockEnd: tokens.space4,
  },
  codePanelHeader: {
    alignItems: "center",
    display: "flex",
    // Golden: the code line box starts 9px under the 18px header row.
    marginBlockEnd: "9px",
    paddingInline: tokens.space3,
  },
  codePanelLanguage: {
    color: tokens.codeLabelText,
    fontSize: "13px",
    fontWeight: 700,
    lineHeight: "18px",
  },
  codePanelCopy: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.codeLabelText,
    cursor: "pointer",
    display: "flex",
    height: "18px",
    marginInlineStart: "auto",
    padding: 0,
  },
  // The Builder's markdown code runs 12px mono in a 22px box (measured from
  // the golden's glyph advances).
  codePanelPre: {
    fontFamily: tokens.monoFamily,
    fontSize: "12px",
    lineHeight: "22px",
    marginBlock: 0,
    overflowX: "auto",
    paddingInline: tokens.space2,
    tabSize: "4",
    whiteSpace: "pre",
  },
  // Header block scale (measured): default and level 2 are 15px/900, level 1
  // is 18px/900, levels 3-4 are 15px/700. Non-first headers gain a 15px top
  // margin (base.css zeroes it back to 4px for the first block).
  heading: {
    fontWeight: 900,
    marginBlockEnd: tokens.space1,
    marginBlockStart: "15px",
  },
  heading1: {
    fontSize: tokens.largeFontSize,
    lineHeight: tokens.largeLineHeight,
  },
  heading2: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
  },
  heading3: {
    fontSize: tokens.fontSize,
    fontWeight: 700,
    lineHeight: tokens.lineHeight,
  },
  heading4: {
    fontSize: tokens.fontSize,
    fontWeight: 700,
    lineHeight: tokens.lineHeight,
  },
  divider: {
    borderBlockEndColor: tokens.outlineFaint,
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
  // Sourceless images (e.g. slack_file by id) render a placeholder frame;
  // unmeasured chrome (inferred), sized to stay visible at every variant.
  imagePlaceholder: {
    alignItems: "center",
    backgroundColor: tokens.surfaceSunken,
    color: tokens.textSecondary,
    display: "flex",
    justifyContent: "center",
    minHeight: "48px",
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
  // Slack context text is a 13px/18px inline box sitting on the baseline of
  // a 15px/22px element line box (measured), followed by a 16px spacer.
  contextElement: {
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    minWidth: 0,
    paddingInlineEnd: tokens.space4,
  },
  contextText: {
    color: tokens.contextText,
    display: "inline",
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  contextImage: {
    borderRadius: "2px",
    height: "20px",
    objectFit: "cover",
    width: "20px",
  },
  // Builder capture: 12px of space above and below the control row. With the
  // block's 4px padding and the root's 4px end padding that is an 8px start
  // margin (kept on the first block by base.css) and a 4px end margin.
  // Items align to the row bottom: the choices-pickers golden bottom-aligns
  // the overflow button with a datetimepicker whose timezone note makes its
  // flex item taller than the 28px button.
  actions: {
    alignItems: "flex-end",
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space2,
    marginBlockEnd: tokens.space1,
    marginBlockStart: tokens.space2,
  },
  // Builder c-button (measured 2026-09-05, light/dark): 28px outline pill;
  // hover adds a two-layer drop shadow and, in light, the sunken fill; a
  // press keeps the fill and drops the shadow; keyboard focus swaps the
  // border for the link-colored focus ring. Filled variants override the
  // fill and never change it on hover.
  button: {
    alignItems: "center",
    backgroundColor: {
      default: tokens.surfaceRaised,
      ":hover": tokens.buttonHoverSurface,
      ":active": tokens.buttonHoverSurface,
    },
    borderColor: {
      default: tokens.controlBorder,
      ":focus-visible": "transparent",
    },
    borderRadius: {
      default: tokens.radiusSmall,
      ":focus-visible": tokens.radiusMedium,
    },
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":hover": tokens.controlHoverShadow,
      ":active": "none",
      ":focus-visible": tokens.focusRing,
    },
    color: tokens.controlText,
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    height: "28px",
    justifyContent: "center",
    lineHeight: "normal",
    maxWidth: "100%",
    // Short labels center inside a 56px floor (section-accessories golden:
    // "Open" renders 56px wide while padding-driven buttons measure 9px
    // insets).
    minWidth: "56px",
    outlineStyle: "none",
    paddingBlockEnd: "1px",
    paddingBlockStart: 0,
    paddingInline: tokens.space2,
    textDecorationLine: "none",
    whiteSpace: "nowrap",
  },
  buttonCompact: {
    minWidth: 0,
  },
  buttonPrimary: {
    backgroundColor: tokens.buttonPrimarySurface,
    borderWidth: 0,
    color: "#ffffff",
  },
  buttonDanger: {
    backgroundColor: tokens.buttonDangerSurface,
    borderWidth: 0,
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
    borderRadius: tokens.radiusControl,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.controlText,
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    fontWeight: 400,
    height: "28px",
    justifyContent: "flex-start",
    lineHeight: tokens.smallLineHeight,
    paddingInline: "28px",
    position: "relative",
    width: "195px",
  },
  // Builder golden (choices-pickers): the standalone timepicker pill is
  // 190px, the datepicker 195px.
  pickerTime: {
    width: "190px",
  },
  // Datetimepicker pills (Builder golden): 229x36, 15px text 34px from the
  // left border, 18px glyphs (calendar/clock 10px in, chevron 12px in).
  pickerLarge: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: tokens.lineHeight,
    paddingInlineStart: "34px",
    width: "229px",
  },
  // Picker glyph offsets measured from the choices-pickers golden: icon ink
  // starts 8px inside the 28px pills (12px in the 36px pills) and chevron
  // ink always ends 13px before the right border.
  pickerIcon: {
    color: tokens.contextText,
    display: "flex",
    insetBlockStart: "50%",
    insetInlineStart: "7px",
    position: "absolute",
    transform: "translateY(-50%)",
  },
  pickerIconLarge: {
    insetInlineStart: "11px",
  },
  // Small pill chevrons take the label color; the 36px datetimepicker pills
  // grey theirs down to the icon color (both measured from the golden).
  pickerChevron: {
    color: tokens.controlText,
    display: "flex",
    insetBlockStart: "50%",
    insetInlineEnd: "10px",
    pointerEvents: "none",
    position: "absolute",
    transform: "translateY(-50%)",
  },
  pickerChevronLarge: {
    color: tokens.contextText,
    insetInlineEnd: "9px",
  },
  // The datetimepicker's time pill pulls its chevron 4px further in than the
  // date pill (both themes of the Builder golden).
  pickerChevronLargeTime: {
    insetInlineEnd: "13px",
  },
  // The datetimepicker renders a date pill plus a time-pill column whose
  // timezone note hangs under the time pill and wraps at its width.
  dateTimeRow: {
    alignItems: "flex-start",
    display: "inline-flex",
    gap: tokens.space2,
  },
  dateTimeColumn: {
    display: "inline-flex",
    flexDirection: "column",
  },
  // Note metrics from the choices-pickers golden: 13px/18px #616061 text in
  // a box 4px under the pill, spanning the time pill (min-content +
  // minWidth) and wrapping "(US and / Canada)" — the golden wrap point
  // falls between 186px and 223px of text width, so the end padding pins it
  // below both bounds.
  dateTimeNote: {
    color: tokens.contextText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    marginBlockStart: tokens.space1,
    minWidth: "100%",
    paddingInlineEnd: tokens.space2,
    width: "min-content",
  },
  // Flex slot that keeps a decorative icon glyph centered and unsquished.
  iconSlot: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
  // Selected values keep the body text color; only the chevron brightens to
  // controlText (dark Builder golden).
  select: {
    appearance: "none",
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusControl,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    fontFamily: tokens.fontFamily,
  },
  // Builder golden (single-selects): 190x28 pill, 13px/400 value text 8px
  // from the border, selected values in the text color, placeholders faded.
  selectSingle: {
    fontSize: tokens.smallFontSize,
    height: "28px",
    paddingBlock: 0,
    paddingInlineEnd: "24px",
    paddingInlineStart: tokens.space2,
    width: "100%",
  },
  // Multi selects render as a native listbox (no Builder golden; the Builder
  // preview fails to mount them) and keep a roomier box for the option rows.
  selectMulti: {
    fontSize: "14px",
    height: "36px",
    maxWidth: "100%",
    minWidth: "160px",
    paddingInline: tokens.space3,
  },
  selectPlaceholder: {
    color: tokens.fadedText,
  },
  // Single selects draw their own chevron-down (appearance: none removes the
  // native arrow); the wrapper hosts the absolutely positioned glyph and
  // fixes the Builder's 190px control width.
  selectWrap: {
    display: "inline-flex",
    maxWidth: "100%",
    position: "relative",
    width: "190px",
  },
  // Chevron ink sits 13px in from the pill border (10px box inset at size 16).
  selectChevron: {
    color: tokens.controlText,
    display: "flex",
    insetBlockStart: "50%",
    insetInlineEnd: "10px",
    pointerEvents: "none",
    position: "absolute",
    transform: "translateY(-50%)",
  },
  // Choice groups own their actions row (Builder golden: each group renders
  // full-width) and add 8px under the group on top of the 8px flex gap.
  choiceGroup: {
    borderStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
    margin: 0,
    marginBlockEnd: tokens.space2,
    padding: 0,
    width: "100%",
  },
  choice: {
    alignItems: "flex-start",
    display: "flex",
    gap: tokens.space2,
  },
  // Builder checkbox: 14x14, 3px radius, controlBorder when unchecked and a
  // link-blue fill with a white check when checked, centered on the 22px
  // first label line.
  choiceCheckbox: {
    appearance: "none",
    backgroundColor: {
      default: tokens.surfaceRaised,
      ":checked": tokens.link,
    },
    backgroundImage: {
      default: "none",
      ":checked":
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E\")",
    },
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "12px 12px",
    borderColor: {
      default: tokens.controlBorder,
      ":checked": tokens.link,
    },
    borderRadius: "3px",
    borderStyle: "solid",
    borderWidth: "1px",
    cursor: "pointer",
    flexShrink: 0,
    height: "14px",
    margin: 0,
    // Golden: checkbox tops sit 3px under the row (the 13px radio uses 4px).
    marginBlockStart: "3px",
    width: "14px",
  },
  // Radios stay native (the Builder golden shows Chrome's 13px accent
  // control); only the default margins are normalized.
  choiceRadio: {
    flexShrink: 0,
    height: "13px",
    margin: 0,
    marginBlockStart: tokens.space1,
    width: "13px",
  },
  inputBlock: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space1,
  },
  // Builder golden (text-inputs): 8px label-to-control gap (flex gap + this
  // margin) but only the plain 4px gap before the hint below the control.
  inputLabel: {
    fontWeight: 700,
    marginBlockEnd: tokens.space1,
  },
  // Builder golden (text-inputs): 28px single-line pill, 13px/18px value
  // text, 8px inline padding, 6px control radius, same translucent control
  // border as the select pills. No required asterisk anywhere.
  input: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusControl,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    height: "28px",
    lineHeight: tokens.smallLineHeight,
    paddingBlock: "4px",
    paddingInline: tokens.space2,
    width: "100%",
  },
  // Multiline keeps the 15px/22px message type on a 104px field with wider
  // 12px inline padding (both measured from the Builder golden).
  inputMultiline: {
    fontSize: tokens.fontSize,
    height: "auto",
    lineHeight: tokens.lineHeight,
    minHeight: "104px",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
    resize: "vertical",
  },
  inputWithIcon: {
    paddingInlineStart: "28px",
  },
  inputIconWrap: {
    display: "block",
    position: "relative",
    width: "100%",
  },
  // Email/URL glyph: same muted gray as context text (measured #616061 /
  // #ababad), inked from 10px inside the field edge.
  inputIcon: {
    color: tokens.contextText,
    display: "inline-flex",
    insetBlockStart: "50%",
    insetInlineStart: "8px",
    pointerEvents: "none",
    position: "absolute",
    transform: "translateY(-50%)",
  },
  // Scrollbars are hidden for deterministic rendering across platforms
  // (macOS overlay scrollbars appear nondeterministically in captures).
  tableScroller: {
    maxWidth: "100%",
    overflowX: "auto",
    scrollbarWidth: "none",
  },
  // Slack tables (measured): content-sized auto layout, 15px/22px text, no
  // header fill, no striping. The outer hairline is the table's own rounded
  // border (both table goldens show ~4px corners); cells only draw the inner
  // dividers so edges never double up.
  table: {
    borderCollapse: "separate",
    borderColor: tokens.outlineFaint,
    borderRadius: tokens.radiusSmall,
    borderSpacing: 0,
    borderStyle: "solid",
    borderWidth: "1px",
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    marginBlock: tokens.space1,
  },
  tableCell: {
    borderInlineEndColor: tokens.outlineFaint,
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: "1px",
    borderBlockEndColor: tokens.outlineFaint,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
    fontWeight: 400,
    // Acts as min-height on table cells; single-line cells render 28px tall.
    height: "28px",
    paddingBlockEnd: 0,
    paddingBlockStart: "2px",
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "top",
    whiteSpace: "nowrap",
  },
  tableHeader: {
    fontWeight: 700,
    // Builder rows pitch 28px but the header pitch is 27px.
    height: "27px",
  },
  tableCellLastColumn: {
    borderInlineEndWidth: 0,
  },
  tableCellLastRow: {
    borderBlockEndWidth: 0,
    // Keep the 27px content height of bordered rows after dropping the divider.
    height: "27px",
  },
  tableCellWrapped: {
    whiteSpace: "normal",
  },
  // Builder golden (cards): 340px shadowless card with a 12px radius and a
  // hairline cardBorder. Content runs a 12px rhythm; actions sit in the flow
  // with no divider above them.
  card: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.cardBorder,
    borderRadius: tokens.radiusLarge,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.controlText,
    display: "flex",
    flexDirection: "column",
    maxWidth: "100%",
    minWidth: 0,
    overflow: "hidden",
    width: "340px",
  },
  // Standalone cards and carousels stack on a 20px rhythm (8px own margin on
  // each side of the shared 4px block frame), like alert chips. The margin
  // lives on the card, not the frame, so the frame's -4px end margin (a
  // longhand StyleX would let win over a shorthand) stays intact.
  cardStandalone: {
    marginBlock: tokens.space2,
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
    gap: tokens.space3,
    padding: tokens.space3,
  },
  // Builder card header (measured 2026-09-05): a 36px icon slot (24px glyph
  // centred) 12px before the text column; title 15px/700 on a 22.5px line,
  // subtitle 13px on a 16.25px line in the tertiary tone.
  cardHeading: {
    alignItems: "center",
    columnGap: tokens.space3,
    display: "flex",
  },
  cardIconSlot: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    height: "36px",
    justifyContent: "center",
    width: "36px",
  },
  cardIcon: {
    borderRadius: tokens.radiusSmall,
    height: "36px",
    objectFit: "cover",
    width: "36px",
  },
  cardTitle: {
    color: tokens.controlText,
    fontWeight: 700,
    lineHeight: "22.5px",
  },
  cardSubtitle: {
    color: tokens.textTertiary,
    fontSize: tokens.smallFontSize,
    lineHeight: "16.25px",
  },
  // Subtext runs 13px/18px at 70% of the body ink.
  cardSubtext: {
    color: tokens.fadedText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  // Actions sit at the end of the card, 8px apart, with no button width floor.
  cardActions: {
    columnGap: tokens.space2,
    display: "flex",
    justifyContent: "flex-end",
  },
  // Carousel rail: 340px cards 16px apart; the block keeps 8px margins and
  // the Builder's scroller reserves 8px above the rail (padding cancelled by
  // a negative margin), which is where its pager centres.
  carousel: {
    columnGap: tokens.space4,
    display: "flex",
    maxWidth: "100%",
    overflowX: "auto",
    scrollbarWidth: "none",
    scrollSnapType: "x mandatory",
  },
  carouselFrame: {
    marginBlock: tokens.space2,
    position: "relative",
  },
  carouselCard: {
    flexShrink: 0,
    scrollSnapAlign: "start",
  },
  // Floating 32px pager: raised circle with the control shadow, 20px caret in
  // the secondary tone, 12px from the edge, centred 4px above the rail's
  // midline.
  carouselNav: {
    alignItems: "center",
    backgroundColor: tokens.surfaceRaised,
    borderRadius: "50%",
    borderStyle: "none",
    boxShadow: tokens.controlHoverShadow,
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "flex",
    height: "32px",
    insetBlockStart: "calc(50% - 4px)",
    justifyContent: "center",
    padding: 0,
    position: "absolute",
    transform: "translateY(-50%)",
    width: "32px",
    zIndex: 1,
  },
  carouselNavNext: {
    insetInlineEnd: tokens.space3,
  },
  carouselNavPrev: {
    insetInlineStart: tokens.space3,
  },
  // Builder golden (alert): 48px content-width chips with an 8px radius,
  // 16px inline padding, a 20px level glyph 14px before controlText copy,
  // and a tinted per-level surface. Chips stack on a 20px rhythm — 8px own
  // margin on each side of the shared 4px block frame.
  alert: {
    alignItems: "center",
    backgroundColor: tokens.alertDefaultSurface,
    borderRadius: tokens.radiusMedium,
    color: tokens.controlText,
    columnGap: "14px",
    display: "flex",
    height: "48px",
    marginBlock: tokens.space2,
    paddingInline: tokens.space4,
    width: "fit-content",
  },
  alertIcon: {
    color: tokens.alertDefaultIcon,
  },
  alertInfo: {
    backgroundColor: tokens.alertInfoSurface,
  },
  // The info glyph reuses the link blue (measured #1264a3 / #2ba5ce).
  alertIconInfo: {
    color: tokens.link,
  },
  alertWarning: {
    backgroundColor: tokens.alertWarningSurface,
  },
  alertIconWarning: {
    color: tokens.alertWarningIcon,
  },
  alertError: {
    backgroundColor: tokens.alertErrorSurface,
  },
  alertIconError: {
    color: tokens.alertErrorIcon,
  },
  alertSuccess: {
    backgroundColor: tokens.alertSuccessSurface,
  },
  alertIconSuccess: {
    color: tokens.alertSuccessIcon,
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
  // Collapsible marker; base.css hides the native <summary> triangle and
  // rotates this chevron when the <details> host is open.
  containerChevron: {
    alignItems: "center",
    color: tokens.textSecondary,
    display: "flex",
    flexShrink: 0,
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
  // Slack agent toggle bar (measured 2026-09-05): a 22.5px row hosting a 12px
  // status glyph (6px down, 8px before the title), a 13px title on Slack's
  // 19.5px line in the tertiary tone, and a 13px caret 4px after it. Bars
  // stack 8px apart (8px block margins; the first block drops its top one).
  toggleBarHost: {
    marginBlock: tokens.space2,
  },
  toggleBar: {
    alignItems: "flex-start",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusLarge,
    color: tokens.text,
    cursor: "pointer",
    display: "flex",
    height: "22.5px",
    listStyleType: "none",
    padding: 0,
    width: "fit-content",
  },
  toggleBarStatic: {
    cursor: "default",
    marginBlock: tokens.space2,
  },
  toggleBarIcon: {
    alignItems: "center",
    color: tokens.textTertiary,
    display: "flex",
    flexShrink: 0,
    height: "12px",
    justifyContent: "center",
    marginBlockStart: "6px",
    marginInlineEnd: tokens.space2,
    width: "12px",
  },
  toggleBarIconComplete: {
    color: tokens.textSecondary,
  },
  toggleBarIconSpinner: {
    color: tokens.link,
  },
  // The title container keeps the 22px body line so the 13px inline title
  // sits on the body baseline, as in the Builder.
  toggleBarTitle: {
    color: tokens.textTertiary,
    height: "22.5px",
    lineHeight: tokens.lineHeight,
    whiteSpace: "nowrap",
  },
  toggleBarTitleText: {
    fontSize: tokens.smallFontSize,
    lineHeight: "19.5px",
  },
  toggleBarCaret: {
    alignItems: "center",
    display: "inline-flex",
    height: "13px",
    marginInlineStart: tokens.space1,
    verticalAlign: "-2px",
    width: "13px",
  },
  // The bar is a real button (Slack's toggleBarButton): no chrome of its own.
  toggleBarButton: {
    borderStyle: "none",
    fontFamily: tokens.fontFamily,
    margin: 0,
    outlineStyle: "none",
    textAlign: "start",
  },
  // Revealed content runs at 13px/19.07 in the tertiary tone.
  toggleBarContent: {
    color: tokens.textTertiary,
    fontSize: tokens.smallFontSize,
    lineHeight: "19.0668px",
  },
  // Standalone task card content: details/output indented 20px; the sources
  // row sits 4px lower (Slack's empty output slot keeps its 4px margin).
  taskContentSection: {
    paddingInlineStart: "20px",
  },
  taskContentSources: {
    paddingBlockStart: tokens.space1,
  },
  taskSources: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space2,
    minHeight: "19.0668px",
  },
  plan: {
    display: "flex",
    flexDirection: "column",
  },
  // Plan timeline (measured 2026-09-06): each task is a flex row with an 8px
  // gap between a 12px indicator column and the content.
  planTask: {
    display: "flex",
    gap: tokens.space2,
  },
  planTaskIndicator: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    gap: tokens.space1,
    width: "12px",
  },
  // A 1px hairline: 6px above the icon (12px on the first task), then filling
  // down to the row's end.
  planTaskLine: {
    backgroundColor: tokens.planLine,
    flexShrink: 0,
    height: "6px",
    width: "1px",
  },
  planTaskLineFirst: {
    height: "12px",
  },
  planTaskLineTail: {
    flexGrow: 1,
    height: "auto",
  },
  // 12×8 icon slot with 2px block margins: a 5px dot, or the 12px spinner
  // overflowing it evenly.
  planTaskIcon: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    height: "8px",
    justifyContent: "center",
    marginBlock: "2px",
    width: "12px",
  },
  planTaskDot: {
    backgroundColor: tokens.textTertiary,
    borderRadius: "50%",
    display: "block",
    height: "5px",
    width: "5px",
  },
  planTaskDotDone: {
    backgroundColor: tokens.textSecondary,
  },
  planTaskSpinner: {
    color: tokens.textTertiary,
    display: "flex",
    flexShrink: 0,
    height: "12px",
    width: "12px",
  },
  planTaskBody: {
    flexGrow: 1,
    minWidth: 0,
  },
  planTaskBodyFirst: {
    paddingBlockStart: "6px",
  },
  // 31px header: 4px block padding around a 19.07px title with 2px margins,
  // and a 13px caret 6px down when the task can collapse.
  planTaskHeader: {
    alignItems: "center",
    color: tokens.textTertiary,
    display: "flex",
    gap: tokens.space1,
    paddingBlock: tokens.space1,
    width: "fit-content",
  },
  planTaskHeaderButton: {
    backgroundColor: "transparent",
    borderStyle: "none",
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    margin: 0,
    outlineStyle: "none",
    paddingInline: 0,
    textAlign: "start",
  },
  planTaskTitle: {
    fontSize: tokens.smallFontSize,
    lineHeight: "19.0668px",
    marginBlock: "2px",
  },
  planTaskCaret: {
    alignItems: "center",
    alignSelf: "flex-start",
    display: "flex",
    height: "13px",
    marginBlockStart: "6px",
    width: "13px",
  },
  planTaskContent: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space1,
  },
  // context_actions (measured 2026-09-05): adjacent 32px unstyled icon
  // buttons with 18px glyphs in the secondary tone, radius 8, no gap, no
  // block margins beyond the frame.
  contextActions: {
    alignItems: "flex-end",
    display: "flex",
  },
  contextActionButton: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.iconButtonHoverSurface,
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: {
      default: tokens.textSecondary,
      ":hover": tokens.controlText,
    },
    cursor: "pointer",
    display: "flex",
    height: "32px",
    justifyContent: "center",
    padding: 0,
    width: "32px",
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
  // Markdown flows as a document (Builder golden): paragraphs, lists, and
  // tables carry an 8px block gap, headings own their offsets, and the code
  // panel runs a 16px/12px rhythm. A flex column with a uniform gap cannot
  // reproduce the golden's heading-to-paragraph seam.
  markdown: {
    display: "block",
  },
  mdBlockGap: {
    marginBlockEnd: tokens.space2,
  },
  // Golden: the first markdown heading sits flush with the block's top edge.
  mdHeadingFirst: {
    marginBlockStart: 0,
  },
  // data_visualization card + plot chrome; every value measured in the
  // Builder (docs/slack-style-baseline.md, "data_visualization card").
  chartScroller: {
    marginBlock: tokens.space2,
    maxWidth: "100%",
    overflowX: "auto",
    scrollbarWidth: "none",
  },
  chartCard: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.outlineFaint,
    borderRadius: tokens.radiusLarge,
    borderStyle: "solid",
    borderWidth: "1px",
    maxWidth: "624px",
    minWidth: "400px",
    width: "100%",
  },
  chartContent: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space2,
    paddingBlock: tokens.space3,
    paddingInline: tokens.space3,
  },
  chartTitle: {
    color: tokens.text,
    fontSize: tokens.largeFontSize,
    fontWeight: 900,
    lineHeight: tokens.largeLineHeight,
    marginBlock: 0,
  },
  chartPlotArea: {
    display: "flex",
    flexDirection: "column",
  },
  chartCanvas: {
    position: "relative",
  },
  chartSvg: {
    display: "block",
    userSelect: "none",
  },
  chartGridline: {
    stroke: tokens.outlineFaint,
  },
  chartTickText: {
    fill: tokens.chartTickText,
    fontFamily: tokens.chartTickFontFamily,
    fontSize: tokens.smallFontSize,
  },
  chartLinePath: {
    strokeLinejoin: "bevel",
    strokeWidth: "2px",
  },
  chartAreaFill: {
    fillOpacity: 0.7,
  },
  // Series 7-12 have no measured pastel tint; fall back to the stroke color
  // at low opacity (inferred).
  chartAreaFallbackFill: {
    fillOpacity: tokens.chartAreaFallbackOpacity,
  },
  pieSlice: {
    stroke: tokens.surfaceRaised,
    strokeLinejoin: "round",
    strokeWidth: "2px",
  },
  chartXAxisLabel: {
    color: tokens.text,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    lineHeight: tokens.smallLineHeight,
    paddingBlockStart: tokens.space2,
    paddingInlineStart: "74px",
    textAlign: "center",
  },
  chartYAxisLabel: {
    alignItems: "center",
    display: "flex",
    height: "326px",
    insetBlockStart: "8px",
    insetInlineStart: 0,
    justifyContent: "center",
    position: "absolute",
    width: "18px",
  },
  chartYAxisLabelText: {
    color: tokens.text,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    lineHeight: tokens.smallLineHeight,
    whiteSpace: "nowrap",
    writingMode: "sideways-lr",
  },
  chartLegend: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    fontSize: tokens.smallFontSize,
    gap: tokens.space2,
    justifyContent: "center",
    lineHeight: tokens.smallLineHeight,
    paddingBlockStart: tokens.space2,
  },
  chartLegendCartesian: {
    paddingInlineStart: "74px",
  },
  chartLegendItem: {
    alignItems: "center",
    display: "flex",
    gap: tokens.space2,
    whiteSpace: "nowrap",
  },
  chartLegendSwatch: {
    borderRadius: "9999px",
    display: "block",
    height: "10px",
    width: "10px",
  },
  // data_table chrome; every value measured in the Builder
  // (docs/slack-style-baseline.md, "data_table block").
  dataTable: {
    display: "flex",
    flexDirection: "column",
    marginBlock: tokens.space1,
  },
  dataTableHeaderBar: {
    alignItems: "center",
    display: "flex",
    gap: tokens.space2,
    paddingBlock: tokens.space2,
    paddingInline: tokens.space1,
  },
  dataTableTitle: {
    flexGrow: 1,
    fontWeight: 900,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dataTableFilter: {
    alignItems: "center",
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.text,
    display: "flex",
    flexShrink: 0,
    fontSize: tokens.smallFontSize,
    height: "28px",
    paddingInline: tokens.space1,
    width: "188px",
  },
  // Slack draws the filter magnifier in body ink (#1d1c1d measured), not the
  // secondary tone the surrounding icon buttons use.
  dataTableFilterIcon: {
    color: tokens.text,
    paddingInlineStart: tokens.space1,
  },
  dataTableFilterInput: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.text,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    minWidth: 0,
    outline: "none",
    paddingBlock: 0,
    paddingInline: tokens.space1,
    width: "100%",
  },
  dataTableIconButton: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.surfaceSunken,
    },
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "inline-flex",
    flexShrink: 0,
    height: "28px",
    justifyContent: "center",
    paddingBlock: 0,
    paddingInline: 0,
    width: "28px",
  },
  dataTableBand: {
    backgroundColor: tokens.sunkenBand,
    borderRadius: tokens.radiusLarge,
    paddingInline: tokens.space1,
  },
  // Without a pagination row the Builder keeps a 4px strip under the last
  // row (measured 136px container for header + two 48px rows).
  dataTableBandUnpaginated: {
    paddingBlockEnd: tokens.space1,
  },
  dataTableTable: {
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    width: "100%",
  },
  dataTableTh: {
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    height: "36px",
    lineHeight: tokens.smallLineHeight,
    paddingBlock: 0,
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "middle",
  },
  dataTableTd: {
    backgroundColor: tokens.surfaceRaised,
    borderBlockStartColor: tokens.controlBorder,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
    color: tokens.text,
    height: "48px",
    paddingBlock: 0,
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "middle",
  },
  dataTableRadiusTopStart: {
    borderStartStartRadius: tokens.radiusMedium,
  },
  dataTableRadiusTopEnd: {
    borderStartEndRadius: tokens.radiusMedium,
  },
  dataTableRadiusBottomStart: {
    borderEndStartRadius: tokens.radiusMedium,
  },
  dataTableRadiusBottomEnd: {
    borderEndEndRadius: tokens.radiusMedium,
  },
  dataTablePagination: {
    alignItems: "center",
    color: tokens.textSecondary,
    display: "flex",
    fontSize: tokens.smallFontSize,
    gap: tokens.space2,
    justifyContent: "center",
    lineHeight: tokens.smallLineHeight,
    paddingBlock: "6px",
  },
  dataTablePageChevron: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "inline-flex",
    fontSize: tokens.fontSize,
    height: "20px",
    justifyContent: "center",
    opacity: {
      default: 1,
      ":disabled": 0.4,
    },
    paddingBlock: 0,
    paddingInline: 0,
    width: "20px",
  },
  dataTablePageButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusSmall,
    borderStyle: "none",
    color: tokens.fadedText,
    cursor: "pointer",
    display: "inline-flex",
    fontSize: tokens.smallFontSize,
    height: "20px",
    justifyContent: "center",
    lineHeight: tokens.smallLineHeight,
    marginInlineStart: tokens.space1,
    minWidth: "20px",
    paddingBlock: 0,
    paddingInline: "6px",
  },
  dataTablePageButtonActive: {
    backgroundColor: tokens.primary,
    color: "#ffffff",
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
  // Video thumbnails carry a centered play badge. The Builder cannot mount
  // video payloads (baseline open questions), so the 48px scrim + 20px glyph
  // is inferred from the Slack client's player affordance.
  videoThumbnail: {
    display: "block",
    position: "relative",
  },
  videoPlayBadge: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: "9999px",
    color: "#ffffff",
    display: "flex",
    height: "48px",
    insetBlockStart: "50%",
    insetInlineStart: "50%",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
    transform: "translate(-50%, -50%)",
    width: "48px",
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

export interface ChartSeriesStyle {
  /** SVG fill in the series color (bars, pie slices). */
  readonly fill: stylex.StyleXStyles;
  /** SVG stroke in the series color (lines, area outlines). */
  readonly stroke: stylex.StyleXStyles;
  /** Legend swatch background in the series color. */
  readonly swatch: stylex.StyleXStyles;
  /**
   * Area fill. Indices 1-6 use the measured pastel tints; 7-12 fall back to
   * the series color (rendered at reduced opacity by the area style).
   */
  readonly tint: stylex.StyleXStyles;
}

const seriesStyles = stylex.create({
  fill1: { fill: tokens.chartSeries1 },
  fill2: { fill: tokens.chartSeries2 },
  fill3: { fill: tokens.chartSeries3 },
  fill4: { fill: tokens.chartSeries4 },
  fill5: { fill: tokens.chartSeries5 },
  fill6: { fill: tokens.chartSeries6 },
  fill7: { fill: tokens.chartSeries7 },
  fill8: { fill: tokens.chartSeries8 },
  fill9: { fill: tokens.chartSeries9 },
  fill10: { fill: tokens.chartSeries10 },
  fill11: { fill: tokens.chartSeries11 },
  fill12: { fill: tokens.chartSeries12 },
  stroke1: { stroke: tokens.chartSeries1 },
  stroke2: { stroke: tokens.chartSeries2 },
  stroke3: { stroke: tokens.chartSeries3 },
  stroke4: { stroke: tokens.chartSeries4 },
  stroke5: { stroke: tokens.chartSeries5 },
  stroke6: { stroke: tokens.chartSeries6 },
  stroke7: { stroke: tokens.chartSeries7 },
  stroke8: { stroke: tokens.chartSeries8 },
  stroke9: { stroke: tokens.chartSeries9 },
  stroke10: { stroke: tokens.chartSeries10 },
  stroke11: { stroke: tokens.chartSeries11 },
  stroke12: { stroke: tokens.chartSeries12 },
  swatch1: { backgroundColor: tokens.chartSeries1 },
  swatch2: { backgroundColor: tokens.chartSeries2 },
  swatch3: { backgroundColor: tokens.chartSeries3 },
  swatch4: { backgroundColor: tokens.chartSeries4 },
  swatch5: { backgroundColor: tokens.chartSeries5 },
  swatch6: { backgroundColor: tokens.chartSeries6 },
  swatch7: { backgroundColor: tokens.chartSeries7 },
  swatch8: { backgroundColor: tokens.chartSeries8 },
  swatch9: { backgroundColor: tokens.chartSeries9 },
  swatch10: { backgroundColor: tokens.chartSeries10 },
  swatch11: { backgroundColor: tokens.chartSeries11 },
  swatch12: { backgroundColor: tokens.chartSeries12 },
  tint1: { fill: tokens.chartSeriesTint1 },
  tint2: { fill: tokens.chartSeriesTint2 },
  tint3: { fill: tokens.chartSeriesTint3 },
  tint4: { fill: tokens.chartSeriesTint4 },
  tint5: { fill: tokens.chartSeriesTint5 },
  tint6: { fill: tokens.chartSeriesTint6 },
});

export const defaultChartSeriesStyle: ChartSeriesStyle = {
  fill: seriesStyles.fill1,
  stroke: seriesStyles.stroke1,
  swatch: seriesStyles.swatch1,
  tint: seriesStyles.tint1,
};

export const chartSeriesStyles: readonly ChartSeriesStyle[] = [
  defaultChartSeriesStyle,
  {
    fill: seriesStyles.fill2,
    stroke: seriesStyles.stroke2,
    swatch: seriesStyles.swatch2,
    tint: seriesStyles.tint2,
  },
  {
    fill: seriesStyles.fill3,
    stroke: seriesStyles.stroke3,
    swatch: seriesStyles.swatch3,
    tint: seriesStyles.tint3,
  },
  {
    fill: seriesStyles.fill4,
    stroke: seriesStyles.stroke4,
    swatch: seriesStyles.swatch4,
    tint: seriesStyles.tint4,
  },
  {
    fill: seriesStyles.fill5,
    stroke: seriesStyles.stroke5,
    swatch: seriesStyles.swatch5,
    tint: seriesStyles.tint5,
  },
  {
    fill: seriesStyles.fill6,
    stroke: seriesStyles.stroke6,
    swatch: seriesStyles.swatch6,
    tint: seriesStyles.tint6,
  },
  {
    fill: seriesStyles.fill7,
    stroke: seriesStyles.stroke7,
    swatch: seriesStyles.swatch7,
    tint: seriesStyles.fill7,
  },
  {
    fill: seriesStyles.fill8,
    stroke: seriesStyles.stroke8,
    swatch: seriesStyles.swatch8,
    tint: seriesStyles.fill8,
  },
  {
    fill: seriesStyles.fill9,
    stroke: seriesStyles.stroke9,
    swatch: seriesStyles.swatch9,
    tint: seriesStyles.fill9,
  },
  {
    fill: seriesStyles.fill10,
    stroke: seriesStyles.stroke10,
    swatch: seriesStyles.swatch10,
    tint: seriesStyles.fill10,
  },
  {
    fill: seriesStyles.fill11,
    stroke: seriesStyles.stroke11,
    swatch: seriesStyles.swatch11,
    tint: seriesStyles.fill11,
  },
  {
    fill: seriesStyles.fill12,
    stroke: seriesStyles.stroke12,
    swatch: seriesStyles.swatch12,
    tint: seriesStyles.fill12,
  },
];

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
