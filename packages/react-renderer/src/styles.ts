import * as stylex from "@stylexjs/stylex";
import { tokens } from "./tokens.stylex.js";

/**
 * Checkbox and radio groups in the Block Kit Builder shrink to their content
 * but never below this width (measured 2026-09-05; 20.3333rem in Slack's CSS).
 * StyleX evaluates style values at compile time, so the constant lives here.
 */
const CHOICE_GROUP_MIN_WIDTH = "325.33px";

type StyleKey =
  | "accessory"
  | "accessoryModal"
  | "accessoryStacked"
  | "accessoryStackedModal"
  | "accessoryImage"
  | "actions"
  | "actionsGrid"
  | "actionsCellModal"
  | "actionsCellFull"
  | "actionsCell"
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
  | "blockFlush"
  | "bold"
  | "button"
  | "buttonAccessoryModal"
  | "buttonCompact"
  | "buttonDanger"
  | "buttonMedium"
  | "buttonMore"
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
  | "choiceDescription"
  | "choiceDescriptionRadio"
  | "choiceGroup"
  | "choiceRadio"
  | "choiceText"
  | "codePanel"
  | "codePanelBody"
  | "codePanelCopy"
  | "codePanelHeader"
  | "codePanelLanguage"
  | "codePanelPre"
  | "codePanelWrap"
  | "colorSwatch"
  | "container"
  | "containerBody"
  | "containerBodyStatic"
  | "containerChevron"
  | "containerHeader"
  | "containerHeaderDivider"
  | "containerHeaderStatic"
  | "containerSubtitle"
  | "containerTitle"
  | "containerTitleGroup"
  | "context"
  | "contextActionButton"
  | "contextActions"
  | "contextElement"
  | "contextImage"
  | "contextImageLine"
  | "contextImageModal"
  | "contextModal"
  | "contextText"
  | "fileInputContent"
  | "fileInputLabel"
  | "fileInput"
  | "composerToolbar"
  | "composerToolbarButton"
  | "composerSeparator"
  | "composerFooterButtons"
  | "composerFooterButtonActive"
  | "composerFooterButton"
  | "composerFooter"
  | "composerEditor"
  | "composerButton"
  | "composer"
  | "controlFill"
  | "dataTable"
  | "dataTableBand"
  | "dataTableBandUnpaginated"
  | "dataTableFilter"
  | "dataTableFilterInput"
  | "dataTableDialogGrid"
  | "dataTableDialogFilter"
  | "dataTableDialogBody"
  | "dataTableDialogClose"
  | "dataTableDialogHeader"
  | "dataTableDialog"
  | "dataTablePaginationHidden"
  | "dataTableTdDivided"
  | "dataTableTdFiller"
  | "dataTableTdTall"
  | "dataTableTdDividedTall"
  | "dataTableThFullscreen"
  | "dataTableThFullscreenLast"
  | "dataTableThFullscreenFirst"
  | "dataTableSortArrow"
  | "dataTableSortButton"
  | "dataTableSortWrap"
  | "dataTableMoreWrap"
  | "dataTableHighlight"
  | "dataTableFilterClear"
  | "dataTableFilterIcon"
  | "dataTableFilterFill"
  | "dataTableHeaderBar"
  | "dataTableIconButton"
  | "dataTablePageButton"
  | "dataTablePageButtonActive"
  | "dataTablePageChevron"
  | "dataTablePageChevronNext"
  | "dataTablePagination"
  | "dataTableRadiusBottomEnd"
  | "dataTableRadiusBottomStart"
  | "dataTableRadiusTopEnd"
  | "dataTableRadiusTopStart"
  | "dataTableSortLabel"
  | "dataTableTable"
  | "dataTableTd"
  | "dataTableTdFirstColumn"
  | "dataTableTdFirstRow"
  | "dataTableTdLastColumn"
  | "dataTableTdLastRow"
  | "dataTableTh"
  | "dataTableTitle"
  | "dateTimeColumn"
  | "dateTimeDateField"
  | "dateTimeNote"
  | "dateTimeRow"
  | "dateTimeRowFull"
  | "divider"
  | "emoji"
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
  | "imageBlock"
  | "imageBlockCaption"
  | "imageBlockImage"
  | "imageBlockMedia"
  | "imageActionMenuWrap"
  | "imageActionButton"
  | "imageActionsVisible"
  | "imageActions"
  | "imageHoverHost"
  | "imageBlockMediaCentred"
  | "imageBlockModal"
  | "imageBlockSize"
  | "imageBlockTitle"
  | "imagePlaceholder"
  | "inlineCode"
  | "input"
  | "inputBlock"
  | "inputIcon"
  | "inputIconMedium"
  | "inputHint"
  | "inputHintLine"
  | "inputIconWrap"
  | "inputLabel"
  | "inputMultiline"
  | "inputMedium"
  | "inputWithIcon"
  | "inputWithIconMedium"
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
  | "mdHeading"
  | "mdSpacerAfter"
  | "mediaToggle"
  | "mediaToggleGlyph"
  | "mention"
  | "overflowButton"
  | "overflowWrap"
  | "overflowButtonMedium"
  | "picker"
  | "pickerChevron"
  | "pickerChevronLarge"
  | "pickerChevronLargeTime"
  | "pickerChevronTime"
  | "pickerFull"
  | "pickerMedium"
  | "pickerMediumTime"
  | "pickerIcon"
  | "pickerIconLarge"
  | "pickerLabel"
  | "pickerLabelDate"
  | "pickerLabelTime"
  | "pickerLarge"
  | "pickerLargeTime"
  | "pickerPlaceholder"
  | "pickerTime"
  | "pickerTrigger"
  | "pickerTriggerLarge"
  | "timeInputMedium"
  | "dateInput"
  | "dateInputMedium"
  | "timeInput"
  | "timeInputLarge"
  | "pickerFaceOpen"
  | "pickerFace"
  | "pickerWrapFull"
  | "pickerWrap"
  | "pieSlice"
  | "plan"
  | "pre"
  | "quote"
  | "reference"
  | "slug"
  | "slugAppIcon"
  | "slugIcon"
  | "slugLink"
  | "mentionMuted"
  | "tag"
  | "citation"
  | "citationButton"
  | "citationContents"
  | "citationGlyph"
  | "citationIndex"
  | "citationLink"
  | "citationLinkInline"
  | "richBorder"
  | "richSection"
  | "richSectionCompact"
  | "richText"
  | "richTextCompact"
  | "root"
  | "rootDark"
  | "rootLight"
  | "section"
  | "sectionModal"
  | "sectionStacked"
  | "sectionContent"
  | "multiField"
  | "multiFieldWithTokens"
  | "multiPlaceholder"
  | "multiSummaryButton"
  | "multiToken"
  | "multiTokenLabel"
  | "multiTokenRemove"
  | "multiTokenRow"
  | "selectChevron"
  | "selectFace"
  | "selectFaceMedium"
  | "selectNative"
  | "selectNativeMulti"
  | "selectPlaceholder"
  | "selectPlaceholderMedium"
  | "selectValue"
  | "selectValueOpen"
  | "selectValueMedium"
  | "calendarPopover"
  | "calendarPopoverAbove"
  | "calendarPopoverInset"
  | "calendar"
  | "calendarHeader"
  | "calendarNav"
  | "calendarTitle"
  | "calendarTable"
  | "calendarWeekday"
  | "calendarCell"
  | "calendarDay"
  | "calendarDayTopStart"
  | "calendarDayTopEnd"
  | "calendarDayBottomStart"
  | "calendarDayBottomEnd"
  | "calendarDayToday"
  | "calendarDayActive"
  | "calendarDaySelected"
  | "calendarClear"
  | "calendarClearButton"
  | "dialog"
  | "dialogBody"
  | "dialogButton"
  | "dialogClose"
  | "dialogConfirm"
  | "dialogFooter"
  | "dialogHeader"
  | "dialogScrim"
  | "dialogText"
  | "dialogTitle"
  | "keyboardKey"
  | "listOption"
  | "listOptionActive"
  | "listOptionActiveMulti"
  | "listOptionCheck"
  | "listOptionLabel"
  | "listDividerRule"
  | "listDivider"
  | "listGroupOption"
  | "listGroupHeader"
  | "listOptionDescription"
  | "listOptionText"
  | "listOptionMuted"
  | "listOptionSelected"
  | "listOptionShortcut"
  | "listPopover"
  | "listPopoverSelect"
  | "listScroller"
  | "menuItem"
  | "menuItemLabel"
  | "menuItems"
  | "menuItemIcon"
  | "menuHeader"
  | "menuPopoverBeside"
  | "menuPopoverFlush"
  | "menuPopoverWide"
  | "menuPopoverNarrow"
  | "menuPopover"
  | "multiSearchInput"
  | "selectInput"
  | "selectInputMedium"
  | "selectInputSummary"
  | "selectInputOpen"
  | "selectWrap"
  | "selectWrapAuto"
  | "selectWrapFull"
  | "selectWrapModalAccessory"
  | "smallText"
  | "strike"
  | "table"
  | "tableCell"
  | "tableCellFirstColumn"
  | "tableCellWrapped"
  | "tableCornerBottomEnd"
  | "tableCornerBottomStart"
  | "tableCornerTopEnd"
  | "tableCornerTopStart"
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
  | "tooltip"
  | "tooltipArrow"
  | "tooltipHost"
  | "unhandled"
  | "underline"
  | "video"
  | "videoAuthor"
  | "videoByline"
  | "videoControls"
  | "videoDescription"
  | "videoFrame"
  | "videoOverlay"
  | "videoPlayHit"
  | "videoPlayLabel"
  | "videoPlayPill"
  | "videoPoster"
  | "videoProvider"
  | "videoProviderIcon"
  | "videoProviderName"
  | "videoRow"
  | "videoTitle"
  | "videoTitleRow"
  | "videoTrigger"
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
  // The Builder renders a markdown block's converted blocks without the
  // 4px frame padding: a leading paragraph starts at 0, a leading heading at
  // its own 4px margin (measured 2026-09-05).
  blockFlush: {
    paddingBlock: 0,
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
  // Accessories keep their intrinsic width (a 220px date picker stays 220px
  // in a 472px modal); the text column flexes.
  accessory: {
    flexShrink: 0,
    marginBlockEnd: tokens.space1,
  },
  // Modal sections (measured 2026-09-06) drop the block margins, set the
  // accessory 12px after the text, and let it end flush.
  sectionModal: {
    gap: tokens.space3,
    marginBlockEnd: 0,
    marginBlockStart: 0,
  },
  accessoryModal: {
    marginBlockEnd: 0,
  },
  // Checkbox and radio accessories stack under the text at full width with
  // 4px above and below (8px above and flush below in modals).
  sectionStacked: {
    flexDirection: "column",
    gap: 0,
  },
  accessoryStacked: {
    marginBlockEnd: tokens.space1,
    marginBlockStart: tokens.space1,
    maxWidth: "none",
  },
  accessoryStackedModal: {
    marginBlockEnd: 0,
    marginBlockStart: tokens.space2,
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
  // Builder (resolved @Slackbot / #general, 2026-09-06): link-blue text on a
  // translucent blue chip, `padding: 1px 2px`, radius 3px, no underline;
  // hover deepens both text and surface.
  mention: {
    backgroundColor: {
      default: tokens.mentionSurface,
      ":hover": tokens.mentionHoverSurface,
    },
    borderRadius: "3px",
    color: {
      default: tokens.link,
      ":hover": tokens.mentionHoverText,
    },
    paddingBlock: "1px",
    paddingInline: "2px",
  },
  // Builder golden (rich-inline): broadcast mentions are bold on the yellow
  // broadcast surface, unlike the blue entity mentions.
  broadcastMention: {
    backgroundColor: tokens.broadcastSurface,
    borderRadius: "3px",
    color: tokens.broadcastText,
    fontWeight: 700,
    paddingBlock: "1px",
    paddingInline: "2px",
  },
  // Slack draws emoji as 22x22 images filling the line box (measured
  // 2026-09-05); the renderer keeps the platform glyph but gives it the same
  // inline box so the surrounding text lands where the Builder's does.
  emoji: {
    alignItems: "center",
    display: "inline-flex",
    fontSize: "17px",
    height: "22px",
    justifyContent: "center",
    lineHeight: "22px",
    verticalAlign: "top",
    width: "22px",
  },
  // Measured (2026-09-05): 13px outer box (11px fill in a 1px context-gray
  // ring), sitting 2px after the hex text and 1px under the baseline.
  colorSwatch: {
    borderColor: tokens.contextText,
    borderRadius: "3px",
    borderStyle: "solid",
    borderWidth: "1px",
    display: "inline-block",
    height: "13px",
    marginInlineStart: "2px",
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
    borderRadius: "3px",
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
      backgroundImage: "radial-gradient(circle closest-side, currentColor 78%, transparent)",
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
  // Builder code panel (measured 2026-09-05, identical for markdown fences
  // and rich_text_preformatted with a language): an 8px-padded wrapper with
  // 4px block margins holds the sunken 12px-radius panel (1px faint border,
  // 4px block margins). Header: 40px row padded 4px 4px 4px 12px with the
  // 13px/700 language label and a 32px copy icon button; code row padded
  // 0 12px 8px 0 around a pre padded 0 8px 8px with 12px/18px mono text.
  codePanelWrap: {
    marginBlock: tokens.space1,
    padding: tokens.space2,
  },
  codePanel: {
    backgroundColor: tokens.surfaceSunken,
    borderColor: tokens.codePanelBorder,
    borderRadius: tokens.radiusLarge,
    borderStyle: "solid",
    borderWidth: "1px",
    marginBlock: tokens.space1,
  },
  codePanelHeader: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    paddingBlock: tokens.space1,
    paddingInlineEnd: tokens.space1,
    paddingInlineStart: tokens.space3,
  },
  codePanelLanguage: {
    color: tokens.codeLabelText,
    fontSize: "13px",
    fontWeight: 700,
    lineHeight: "18px",
  },
  codePanelCopy: {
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
    marginInlineStart: "auto",
    padding: 0,
    width: "32px",
  },
  codePanelBody: {
    display: "flex",
    paddingBlockEnd: tokens.space2,
    paddingInlineEnd: tokens.space3,
  },
  codePanelPre: {
    fontFamily: tokens.monoFamily,
    fontSize: "12px",
    lineHeight: "18px",
    marginBlock: 0,
    maxWidth: "100%",
    overflowX: "auto",
    paddingBlockEnd: tokens.space2,
    paddingBlockStart: 0,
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
  // Image block (measured 2026-09-05): 8px block margins (the first block
  // drops its top one), a 22px caption line, then the image 5px below at its
  // natural size within 600x400 and an 8px radius.
  // flow-root keeps the media's 5px offset from collapsing into the block
  // margin when no caption row precedes it (home tab).
  imageBlock: {
    display: "flow-root",
    marginBlock: tokens.space2,
  },
  imageBlockCaption: {
    color: tokens.contextText,
    lineHeight: tokens.lineHeight,
    minHeight: tokens.lineHeight,
  },
  imageBlockTitle: {
    display: "inline-block",
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  imageBlockSize: {
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  // Slack's expandable trigger (image and video captions): a 15px caret in the
  // highlight tone pulled up 4px so it rides the caption baseline; keyboard
  // focus draws the standard ring on an 8px-radius box.
  mediaToggle: {
    backgroundColor: "transparent",
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    boxShadow: {
      default: "none",
      ":focus-visible": tokens.focusRing,
    },
    color: tokens.highlight,
    cursor: "pointer",
    display: "inline-block",
    height: "16.7px",
    lineHeight: "15px",
    marginBlockStart: "-4px",
    outlineStyle: "none",
    padding: 0,
    verticalAlign: "baseline",
    width: "15px",
  },
  // The glyph box mirrors Slack's 15x18 icon-font run. Top-aligned so the
  // button's baseline comes from its 15px text strut (the box then starts 2px
  // below the caption's content top, as in the Builder) and dropped so the
  // caret's top edge lands on the Builder's row (15.2px into the caption).
  // Slack's glyph snaps with the text baseline (line top + 14.7px rounded);
  // our box snaps on its own top edge, so 1.7px rather than 2px keeps both on
  // the same pixel row when the line sits at a fractional offset (video
  // bylines are 22.7px tall).
  mediaToggleGlyph: {
    display: "inline-flex",
    height: "18px",
    insetBlockStart: "1.7px",
    position: "relative",
    verticalAlign: "top",
    width: "15px",
  },
  imageBlockMedia: {
    marginBlockStart: "5px",
  },
  imageHoverHost: {
    position: "relative",
    width: "fit-content",
  },
  // Hover toolbar (measured 2026-09-06): 72×40, 10px inside the top-right
  // corner, radius 12, the popover ring plus a soft drop shadow, 4px padding.
  imageActions: {
    alignItems: "center",
    backgroundColor: tokens.surfaceRaised,
    borderRadius: tokens.radiusLarge,
    boxShadow: `0 0 0 1px ${tokens.popoverRing}, 0 1px 3px rgba(0, 0, 0, 0.08)`,
    display: "flex",
    insetBlockStart: "10px",
    insetInlineEnd: "10px",
    opacity: 0,
    padding: tokens.space1,
    position: "absolute",
    zIndex: 5,
  },
  imageActionsVisible: {
    opacity: 1,
  },
  imageActionButton: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.iconButtonHoverSurface,
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "flex",
    height: "32px",
    justifyContent: "center",
    padding: 0,
    textDecorationLine: "none",
    width: "32px",
  },
  imageActionMenuWrap: {
    display: "inline-flex",
    position: "relative",
  },
  // Slack's tooltip: 8px above its anchor, centred; 13px/700 on the inverse
  // surface with a 9px diamond arrow straddling its bottom edge.
  tooltipHost: {
    display: "inline-flex",
    position: "relative",
  },
  tooltip: {
    backgroundColor: tokens.tooltipSurface,
    borderRadius: tokens.radiusMedium,
    color: tokens.tooltipText,
    display: "block",
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    insetBlockEnd: "calc(100% + 8px)",
    insetInlineStart: "50%",
    lineHeight: tokens.smallLineHeight,
    maxWidth: "200px",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
    position: "absolute",
    transform: "translateX(-50%)",
    whiteSpace: "nowrap",
    zIndex: 6,
  },
  tooltipArrow: {
    backgroundColor: tokens.tooltipSurface,
    display: "block",
    height: "9px",
    insetBlockEnd: "-4.5px",
    insetInlineStart: "calc(50% - 4.5px)",
    position: "absolute",
    transform: "rotate(45deg)",
    width: "9px",
  },
  // Modal image blocks span the column with the preview centred, flush to the
  // block above and the title row (also centred) directly beneath.
  imageBlockModal: {
    marginBlock: 0,
    textAlign: "center",
  },
  imageBlockMediaCentred: {
    display: "flex",
    justifyContent: "center",
  },
  // The preview scales to fit a 600x400 box (1080x1080 renders at 400x400,
  // 1280x720 at 600x337) and never exceeds the column. The 1px hairline is an
  // inset outline: an inset box-shadow would paint behind an <img>'s content.
  imageBlockImage: {
    borderRadius: tokens.radiusMedium,
    maxHeight: "400px",
    maxWidth: "min(100%, 600px)",
    objectFit: "cover",
    outlineColor: tokens.imageEdge,
    outlineOffset: "-1px",
    outlineStyle: "solid",
    outlineWidth: "1px",
  },
  // file_input (measured 2026-09-05, modal only): an outline "Upload File"
  // button with a 16px glyph 4px before its label, inside a fieldset that ends
  // with Slack's 20px margin.
  fileInput: {
    marginBlockEnd: "20px",
  },
  fileInputContent: {
    alignItems: "center",
    display: "inline-flex",
    gap: tokens.space1,
  },
  // The label hosts the hidden file input, so focus shows via :focus-within.
  fileInputLabel: {
    borderColor: {
      default: tokens.controlBorder,
      ":focus-within": "transparent",
    },
    boxShadow: {
      default: "none",
      ":hover": tokens.controlHoverShadow,
      ":focus-within": tokens.focusRing,
    },
  },
  // rich_text_input composer (measured 2026-09-05): a 4px-radius card with a
  // 38px formatting bar (28px icon buttons 4px apart on 2px margins, 1x20px
  // separators), the editor padded 8px 12px on a 38px minimum, and a 40px
  // footer with the formatting toggle and emoji buttons.
  composer: {
    backgroundColor: tokens.composerSurface,
    borderColor: {
      default: tokens.composerBorder,
      ":focus-within": "transparent",
    },
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":focus-within": tokens.focusRing,
    },
    color: tokens.text,
    width: "100%",
  },
  composerToolbar: {
    backgroundColor: tokens.composerToolbarSurface,
    borderStartEndRadius: tokens.radiusMedium,
    borderStartStartRadius: tokens.radiusMedium,
    display: "flex",
    height: "38px",
    padding: tokens.space1,
  },
  composerButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusSmall,
    borderStyle: "none",
    color: tokens.fadedText,
    cursor: "pointer",
    display: "flex",
    flexShrink: 0,
    height: "28px",
    justifyContent: "center",
    marginBlockStart: "2px",
    marginInline: "2px",
    padding: "2px",
    width: "28px",
  },
  // The formatting tools sit at 30% until the editor is focused.
  composerToolbarButton: {
    opacity: {
      default: 0.3,
      ":focus-visible": 1,
    },
  },
  composerSeparator: {
    backgroundColor: tokens.codeBorder,
    flexShrink: 0,
    height: "20px",
    marginBlock: "2px",
    marginInline: tokens.space1,
    width: "1px",
  },
  composerEditor: {
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    minHeight: "38px",
    outlineStyle: "none",
    paddingBlock: tokens.space2,
    paddingInline: tokens.space3,
  },
  composerFooter: {
    alignItems: "center",
    display: "flex",
    height: "40px",
    justifyContent: "space-between",
    paddingInlineEnd: tokens.space1,
    paddingInlineStart: "6px",
  },
  composerFooterButtons: {
    alignItems: "center",
    display: "flex",
  },
  composerFooterButton: {
    color: tokens.textSecondary,
    marginBlockEnd: "2px",
    position: "relative",
  },
  // The active formatting toggle underlines its glyph with a 21x1.5px bar.
  composerFooterButtonActive: {
    "::after": {
      backgroundColor: tokens.textSecondary,
      content: '""',
      height: "1.5px",
      insetBlockEnd: tokens.space1,
      insetInlineStart: "3.5px",
      position: "absolute",
      width: "21px",
    },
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
  // Elements stretch to the row (a 20px inline image grows it to 25px and the
  // text keeps its top-aligned line, as in the Builder).
  context: {
    alignItems: "stretch",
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
  // Context images are 20px inline-blocks sitting on the text baseline (which
  // grows the 22px row to 25px, as in the Builder) with a 4px spacer after.
  contextImage: {
    borderRadius: "2px",
    display: "inline-block",
    height: "20px",
    marginInlineEnd: tokens.space1,
    objectFit: "cover",
    verticalAlign: "baseline",
    width: "20px",
  },
  contextImageLine: {
    lineHeight: tokens.lineHeight,
  },
  contextImageModal: {
    height: "16px",
    width: "16px",
  },
  contextModal: {
    marginBlock: 0,
  },
  // Builder capture: 12px of space above and below the control row. With the
  // block's 4px padding and the root's 4px end padding that is an 8px start
  // margin (kept on the first block by base.css) and a 4px end margin.
  // Items align to the row bottom: the choices-pickers golden bottom-aligns
  // the overflow button with a datetimepicker whose timezone note makes its
  // flex item taller than the 28px button.
  // Slack's rows carry 8px above them inside the block and the block ends
  // with an 8px margin (4px net of the frame's -4px) on message and home
  // surfaces; base.css drops that margin in modals.
  actions: {
    alignItems: "flex-end",
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space2,
    marginBlockEnd: tokens.space1,
    paddingBlockStart: tokens.space3,
  },
  // Cells carry no box of their own; checkbox and radio groups take a full
  // row, as Slack's p-actions_block__action--full_width does.
  actionsCell: {
    display: "contents",
  },
  actionsCellFull: {
    display: "block",
    flexBasis: "100%",
  },
  // Modal actions (measured 2026-09-06): a two-column grid of stretched cells
  // (472px column: 228px cells 8px apart, the row's last 8px left empty).
  actionsGrid: {
    alignItems: "stretch",
  },
  actionsCellModal: {
    display: "block",
    flexBasis: "calc(50% - 8px)",
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 0,
  },
  // A control stretched to its host cell.
  controlFill: {
    maxWidth: "none",
    width: "100%",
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
  // Slack's medium button (home tab everywhere, measured 2026-09-06): 36px,
  // 15px text, 8px radius, and an 80px width floor.
  // Medium buttons (measured 2026-09-06 on the confirm dialog's deny button,
  // whose label outgrows the 80px floor): 12px insets.
  buttonMedium: {
    borderRadius: {
      default: tokens.radiusMedium,
      ":focus-visible": tokens.radiusMedium,
    },
    fontSize: tokens.fontSize,
    height: "36px",
    minWidth: "80px",
    paddingInline: tokens.space3,
  },
  // The actions block's "+ N more" trigger pads 12px instead of 8px.
  buttonMore: {
    paddingInline: tokens.space3,
  },
  // Modal section accessories keep the small button but on a 120px floor.
  buttonAccessoryModal: {
    minWidth: "120px",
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
  overflowWrap: {
    display: "inline-flex",
    position: "relative",
    verticalAlign: "top",
  },
  overflowButton: {
    minWidth: "30px",
    paddingInline: "7px",
    width: "30px",
  },
  // Medium overflow: the 15px glyph on 7px insets makes a 31px button.
  overflowButtonMedium: {
    width: "31px",
  },
  // Builder pickers (measured 2026-09-05). Small pickers share the 28px
  // control: the datepicker is a 220px field with the glyph 8px in and the
  // caret slot 4px from the end; the timepicker is the 190px select pill with
  // the glyph 8px in and the caret 8px from the end. Both take 13px text.
  picker: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: {
      default: tokens.controlBorder,
      ":focus-visible": "transparent",
    },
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
    minWidth: 0,
    paddingBlock: 0,
    paddingInlineEnd: "28px",
    paddingInlineStart: "28px",
    position: "relative",
    textAlign: "start",
    width: "220px",
  },
  // (Values below are relative to the 1px border, hence one less than
  // Slack's borderless wrapper insets.)
  pickerTime: {
    paddingInlineEnd: "28px",
    paddingInlineStart: "28px",
    width: "190px",
  },
  // Datetimepicker pills: 36px tall, 15px text on a 22.5px line, glyph 12px
  // in; the date pill pads 32/36, the time pill 33/33. Both flex to the same
  // width inside their row (see dateTimeRow).
  pickerLarge: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "22.5px",
    paddingInlineEnd: "36px",
    paddingInlineStart: "32px",
    width: "100%",
  },
  pickerLargeTime: {
    paddingInlineEnd: "32px",
    paddingInlineStart: "32px",
  },
  // Medium pickers (home tab, modal input blocks; measured 2026-09-06): the
  // datetimepicker pill geometry at a 256px datepicker / 190px timepicker.
  pickerMedium: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "22.5px",
    paddingInlineEnd: "36px",
    paddingInlineStart: "32px",
    width: "256px",
  },
  pickerMediumTime: {
    paddingInlineEnd: "32px",
    paddingInlineStart: "32px",
    width: "190px",
  },
  // Input blocks stretch pickers to the block width on every surface.
  pickerFull: {
    width: "100%",
  },
  pickerPlaceholder: {
    color: tokens.textTertiary,
  },
  pickerLabel: {
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "hidden",
    position: "relative",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Slack's date field is a text input whose text sits 1px lower than a
  // flex-centered line (the 36px time value too); a 28px time value sits on
  // the select's 19.5px line, 1px higher, while its placeholder does not.
  pickerLabelDate: {
    insetBlockStart: "1px",
  },
  pickerLabelTime: {
    insetBlockStart: "-1px",
  },
  // Glyphs take the context tone and sit 8px (small) or 12px (medium) inside.
  pickerIcon: {
    alignItems: "center",
    color: tokens.contextText,
    display: "flex",
    insetBlockStart: 0,
    insetBlockEnd: 0,
    insetInlineStart: "7px",
    position: "absolute",
  },
  pickerIconLarge: {
    insetInlineStart: "11px",
  },
  // Caret slot 20x20: 4px from the end of the date field, 8px in the time
  // pill; the date caret takes the secondary tone, the time caret the text
  // tone.
  pickerChevron: {
    alignItems: "center",
    color: tokens.textSecondary,
    display: "flex",
    height: "20px",
    insetBlockStart: "50%",
    insetInlineEnd: "3px",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
    transform: "translateY(-50%)",
    width: "20px",
  },
  pickerChevronTime: {
    color: tokens.text,
    insetInlineEnd: "7px",
  },
  pickerChevronLarge: {
    insetInlineEnd: "7px",
  },
  pickerChevronLargeTime: {
    color: tokens.text,
    insetInlineEnd: "11px",
  },
  // The datetimepicker is a fit-content flex row of two `flex: 1 1 0`
  // columns (Slack's markup): Chrome sizes the row to the sum of the columns'
  // max-content widths and then splits it evenly. The date column's
  // max-content comes from Slack's 20-character text input, 256px at 15px
  // Lato, so the date pill declares that width and shrinks to its column.
  dateTimeRow: {
    alignItems: "flex-start",
    display: "inline-flex",
    gap: tokens.space2,
    maxWidth: "100%",
  },
  dateTimeRowFull: {
    display: "flex",
    width: "100%",
  },
  dateTimeColumn: {
    display: "flex",
    flexBasis: 0,
    flexDirection: "column",
    flexGrow: 1,
    flexShrink: 1,
    minWidth: "min(200px, 100%)",
  },
  dateTimeDateField: {
    maxWidth: "100%",
    width: "256px",
  },
  // Timezone caption: 13px/18px context tone, 4px under the time pill.
  dateTimeNote: {
    color: tokens.contextText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    marginBlockStart: tokens.space1,
    whiteSpace: "nowrap",
  },
  // Flex slot that keeps a decorative icon glyph centered and unsquished.
  iconSlot: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
  // Builder select (measured 2026-09-05): the visible pill is an aria-hidden
  // face; the real <select> sits on top painted fully transparent so it keeps
  // focus, the native dropdown, and the focus ring (same ring as buttons).
  // Select and time-picker option lists (measured in the Builder 2026-09-06):
  // the popover hangs 4px into the control's bottom edge and 12px past its
  // start edge, on a 6px-radius surface with a 1px ring and a 5px/10px drop
  // shadow; the list itself is padded 12px top and bottom and scrolls past
  // 240px. Select lists never shrink below 322px; time lists follow the
  // control (+22px).
  listPopover: {
    backgroundColor: tokens.listSurface,
    borderRadius: "6px",
    boxShadow: `0 0 0 1px ${tokens.popoverRing}, 0 5px 10px 0 rgba(0, 0, 0, 0.12)`,
    boxSizing: "border-box",
    color: tokens.listOptionText,
    fontSize: tokens.fontSize,
    insetBlockStart: "calc(100% - 4px)",
    insetInlineStart: "-12px",
    lineHeight: tokens.lineHeight,
    overflow: "hidden",
    position: "absolute",
    textAlign: "start",
    width: "calc(100% + 22px)",
    zIndex: 20,
  },
  listPopoverSelect: {
    width: "max(322px, calc(100% + 22px))",
  },
  // Slack's virtualised list promotes itself to a compositing layer, which
  // switches its text to grayscale anti-aliasing; match that so the glyph
  // rasterisation compares.
  listScroller: {
    maxHeight: "264px",
    overflowY: "auto",
    paddingBlock: tokens.space3,
    willChange: "transform",
  },
  listOption: {
    alignItems: "center",
    color: tokens.listOptionText,
    cursor: "pointer",
    display: "flex",
    height: "28px",
    paddingInline: "24px",
    position: "relative",
  },
  // Single-select and time lists paint the active row solid link-blue.
  listOptionActive: {
    backgroundColor: tokens.listActiveSurface,
    color: "#ffffff",
  },
  // Multi-select lists tint the active row and show the Enter key hint.
  listOptionActiveMulti: {
    backgroundColor: tokens.listActiveMultiSurface,
  },
  listOptionSelected: {
    color: tokens.listSelectedText,
  },
  // Input-block selects lead with a muted "Clear selection" row while they
  // hold a value (the datetimepicker's time list too).
  listOptionMuted: {
    color: tokens.listMutedText,
  },
  // Slack's check glyph sits 18px before the label (a 15px icon-font glyph
  // with a 2px trailing gap); ours is a 16px stroke check in the same slot.
  listOptionCheck: {
    display: "flex",
    height: "16px",
    insetInlineStart: "6px",
    position: "absolute",
    width: "16px",
  },
  listOptionLabel: {
    flexGrow: 1,
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Label and description sit on one 22px flex line (Slack's
  // p-block-kit-select_options), the 13px/18px description 4px after.
  listOptionText: {
    alignItems: "center",
    display: "flex",
  },
  listOptionDescription: {
    color: tokens.listMutedText,
    flexShrink: 0,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    marginInlineStart: tokens.space1,
  },
  // Option groups: a 28px header in the secondary tone, options indented 8px
  // more, and a 16px divider row (1px rule, 5px margins) between groups.
  listGroupHeader: {
    color: tokens.textSecondary,
    cursor: "default",
  },
  listGroupOption: {
    paddingInlineStart: "32px",
  },
  listDivider: {
    alignItems: "center",
    display: "flex",
    height: "16px",
  },
  listDividerRule: {
    borderBlockEndStyle: "none",
    borderBlockStartColor: tokens.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
    borderInlineStyle: "none",
    height: 0,
    marginBlock: "5px",
    marginInline: 0,
    width: "100%",
  },
  // 20px keycap: 13px/13px label, 4px insets, 4px radius, 1px inset shadow.
  keyboardKey: {
    alignItems: "center",
    backgroundColor: tokens.keyboardKeySurface,
    borderRadius: tokens.radiusSmall,
    boxShadow: tokens.keyboardKeyShadow,
    color: tokens.keyboardKeyText,
    display: "inline-grid",
    flexShrink: 0,
    fontSize: tokens.smallFontSize,
    height: "20px",
    lineHeight: "13px",
    paddingInline: tokens.space1,
  },
  // Slack wraps the keycap in a block that baseline-aligns it 3.2px into the
  // row's 22px line; the wrapper carries the 16px gap from the label.
  listOptionShortcut: {
    display: "block",
    flexShrink: 0,
    marginInlineStart: tokens.space4,
  },
  // Overflow menu (measured 2026-09-06): 250px wide (200px minimum), 4px
  // below the button, 4px radius, 1px ring plus a 4px/12px drop shadow,
  // 12px list padding, 28px items with 24px insets that fill link-blue on
  // hover and focus.
  menuPopover: {
    backgroundColor: tokens.menuSurface,
    borderRadius: tokens.radiusSmall,
    // Slack pads the menu 0.1px top and bottom (a margin-collapse guard); the
    // fractional edge is part of how its bottom row anti-aliases.
    paddingBlock: "0.1px",
    boxShadow: `0 0 0 1px ${tokens.popoverRing}, ${tokens.menuShadow}`,
    boxSizing: "border-box",
    fontSize: tokens.fontSize,
    insetBlockStart: "calc(100% + 4px)",
    insetInlineStart: 0,
    lineHeight: tokens.lineHeight,
    minWidth: "200px",
    position: "absolute",
    textAlign: "start",
    width: "250px",
    zIndex: 20,
  },
  menuPopoverNarrow: {
    width: "200px",
  },
  menuPopoverWide: {
    width: "300px",
  },
  menuPopoverFlush: {
    insetBlockStart: "100%",
  },
  menuPopoverBeside: {
    insetBlockStart: 0,
    insetInlineEnd: "calc(100% + 4px)",
    insetInlineStart: "auto",
  },
  menuItems: {
    paddingBlock: tokens.space3,
  },
  // Slack's c-menu_item__header: a 26px muted 13px caption (4px/24px padding).
  menuHeader: {
    color: tokens.listMutedText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    paddingBlock: tokens.space1,
    paddingInline: "24px",
  },
  // 16px glyph in a 20px slot, 8px before the label (Slack's c-menu_item__icon).
  menuItemIcon: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    height: "16px",
    marginInlineEnd: tokens.space2,
    width: "20px",
  },
  menuItem: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.listActiveSurface,
      ":focus-visible": tokens.listActiveSurface,
    },
    borderStyle: "none",
    color: {
      default: tokens.menuItemText,
      ":hover": "#ffffff",
      ":focus-visible": "#ffffff",
    },
    cursor: "pointer",
    display: "flex",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    fontWeight: 400,
    height: "28px",
    lineHeight: "28px",
    margin: 0,
    outlineStyle: "none",
    overflowX: "hidden",
    overflowY: "hidden",
    paddingBlock: 0,
    paddingInline: "24px",
    textAlign: "start",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    width: "100%",
  },
  // The timepicker face is a span (the search input owns focus), so it needs
  // the button's border-box sizing; open, its border yields to the ring.
  pickerWrap: {
    display: "inline-flex",
    position: "relative",
    verticalAlign: "top",
  },
  pickerWrapFull: {
    width: "100%",
  },
  // The face keeps the pill's box (its border slot stays transparent: the
  // search input over it draws the visible border and, open, the ring).
  pickerFace: {
    borderColor: {
      default: "transparent",
      ":hover": "transparent",
    },
    boxSizing: "border-box",
  },
  pickerFaceOpen: {
    boxShadow: {
      default: "none",
      ":hover": "none",
    },
  },
  // The time search input is Slack's `c-input_text`: a 28px bordered pill
  // (`padding: 4px 28px`, 18px line) laid exactly over the face.
  timeInput: {
    borderColor: {
      default: tokens.controlBorder,
      ":focus": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxSizing: "border-box",
    height: "28px",
    insetBlockEnd: "auto",
    insetBlockStart: "-1px",
    insetInlineEnd: "-1px",
    insetInlineStart: "-1px",
    lineHeight: tokens.smallLineHeight,
    paddingBlock: tokens.space1,
    paddingInlineEnd: "28px",
    paddingInlineStart: "28px",
  },
  // The caret is Slack's 28px (36px medium) trigger button at the field's end.
  pickerTrigger: {
    backgroundColor: "transparent",
    borderStyle: "none",
    cursor: "pointer",
    height: "28px",
    // The face's padding box starts inside its 1px border; span the border box.
    insetBlockStart: "-1px",
    insetInlineEnd: "-1px",
    margin: 0,
    outlineStyle: "none",
    padding: 0,
    pointerEvents: "auto",
    transform: "none",
    width: "28px",
    zIndex: 2,
  },
  pickerTriggerLarge: {
    height: "36px",
    width: "36px",
  },
  // The date field is 220px (small) with the caret 4px from its end; text
  // starts 28px in like the time field.
  dateInput: {
    paddingInlineEnd: "24px",
  },
  dateInputMedium: {
    paddingInlineEnd: "36px",
    paddingInlineStart: "32px",
  },
  // The datetimepicker's 36px time pill pads 33/33 (32 + the border slot).
  timeInputLarge: {
    paddingInlineEnd: "32px",
    paddingInlineStart: "32px",
  },
  timeInputMedium: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "22.5px",
    paddingBlock: "5.75px",
    paddingInlineEnd: "32px",
    paddingInlineStart: "32px",
  },
  // Date-picker calendar (measured 2026-09-06; see Calendar.tsx). The popover
  // hangs 4px into the field's bottom edge, flush with its end edge (medium
  // fields inset it 4px), or opens upward when the viewport has no room.
  calendarPopover: {
    backgroundColor: tokens.surfaceRaised,
    borderRadius: "6px",
    boxShadow: `0 0 0 1px ${tokens.popoverRing}, 0 4px 12px 0 rgba(0, 0, 0, 0.08)`,
    boxSizing: "border-box",
    color: tokens.text,
    fontSize: tokens.fontSize,
    insetBlockStart: "calc(100% - 4px)",
    insetInlineEnd: 0,
    lineHeight: tokens.lineHeight,
    // Focus lands here when the caret trigger opens the calendar; Slack shows
    // no ring on the popover itself.
    outlineStyle: "none",
    padding: tokens.space4,
    position: "absolute",
    textAlign: "start",
    width: "349px",
    // Slack's popover is a compositing layer, so its text is grayscale
    // anti-aliased; match that.
    willChange: "transform",
    zIndex: 20,
  },
  calendarPopoverAbove: {
    insetBlockEnd: "calc(100% - 4px)",
    insetBlockStart: "auto",
  },
  calendarPopoverInset: {
    insetInlineEnd: tokens.space1,
  },
  // The month view reserves six week rows (340px with its 8px padding) so the
  // popover keeps its height across months.
  calendar: {
    boxSizing: "border-box",
    minHeight: "340px",
    padding: tokens.space2,
  },
  calendarHeader: {
    alignItems: "center",
    display: "flex",
    height: "32px",
    justifyContent: "space-between",
  },
  calendarNav: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": "rgba(29, 155, 209, 0.1)",
    },
    borderRadius: tokens.radiusSmall,
    borderStyle: "none",
    color: tokens.controlText,
    cursor: "pointer",
    display: "flex",
    flexShrink: 0,
    height: "32px",
    justifyContent: "center",
    margin: 0,
    padding: tokens.space1,
    width: "32px",
  },
  calendarTitle: {
    color: tokens.controlText,
    flexGrow: 1,
    fontSize: tokens.fontSize,
    fontWeight: 700,
    lineHeight: tokens.lineHeight,
    paddingInline: "10px",
    textAlign: "center",
  },
  // Collapsed borders with a transparent 1px table border give Slack's
  // half-pixel cell offsets; the header row is 13px/700 on a 19.07px line.
  calendarTable: {
    borderBlockWidth: 0,
    borderCollapse: "collapse",
    borderColor: "transparent",
    borderInlineWidth: "1px",
    borderStyle: "solid",
    marginBlockStart: tokens.space4,
    tableLayout: "fixed",
    width: "302px",
  },
  calendarWeekday: {
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    lineHeight: "19.0668px",
    paddingBlockEnd: "6px",
    paddingBlockStart: tokens.space1,
    paddingInline: 0,
    textAlign: "center",
    width: "43px",
  },
  calendarCell: {
    borderColor: "transparent",
    borderStyle: "solid",
    borderWidth: "1px",
    height: "41px",
    padding: 0,
    verticalAlign: "middle",
    width: "43px",
  },
  // 44×42 buttons in 43×41 cells: neighbours overlap by 1px so their borders
  // draw once, and each sits half a pixel before its cell.
  calendarDay: {
    backgroundColor: {
      default: "transparent",
      ":hover": "rgba(29, 155, 209, 0.2)",
    },
    borderColor: {
      default: tokens.border,
      ":hover": "rgba(29, 155, 209, 0.3)",
    },
    borderStyle: "solid",
    borderWidth: "1px",
    boxSizing: "border-box",
    color: tokens.text,
    cursor: "pointer",
    display: "inline-block",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    fontWeight: 400,
    height: "42px",
    lineHeight: "20px",
    // -1px margins let the 44×42 button fill its cell's 42×40 content box, so
    // neighbouring borders coincide.
    margin: "-1px",
    padding: "10px",
    position: "relative",
    textAlign: "center",
    width: "44px",
    // The hovered day's tinted border wins over its neighbours' overlap.
    zIndex: {
      default: 0,
      ":hover": 1,
    },
  },
  calendarDayTopStart: {
    borderStartStartRadius: tokens.radiusSmall,
  },
  calendarDayTopEnd: {
    borderStartEndRadius: tokens.radiusSmall,
  },
  calendarDayBottomStart: {
    borderEndStartRadius: tokens.radiusSmall,
  },
  calendarDayBottomEnd: {
    borderEndEndRadius: tokens.radiusSmall,
  },
  // Today reads link-blue inside a 32px hairline circle centred on the cell.
  calendarDayToday: {
    color: tokens.listSelectedText,
    "::after": {
      borderColor: tokens.listSelectedText,
      borderRadius: "50%",
      borderStyle: "solid",
      borderWidth: "1px",
      boxSizing: "border-box",
      content: '""',
      height: "32px",
      insetBlockStart: "50%",
      insetInlineStart: "50%",
      position: "absolute",
      transform: "translate(-50%, -50%)",
      width: "32px",
    },
  },
  calendarDayActive: {
    backgroundColor: "rgba(29, 155, 209, 0.2)",
    borderColor: "rgba(29, 155, 209, 0.3)",
  },
  calendarDaySelected: {
    backgroundColor: {
      default: tokens.listActiveSurface,
      ":hover": tokens.listActiveSurface,
    },
    borderRadius: tokens.radiusSmall,
    color: "#ffffff",
  },
  // The datetimepicker's calendar ends in a full-width "Clear selection"
  // row (1px rule, 44px bold button) outside the 16px padding.
  calendarClear: {
    borderBlockStartColor: tokens.popoverRing,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
    marginBlockEnd: "-16px",
    marginBlockStart: tokens.space4,
    marginInline: "-16px",
  },
  calendarClearButton: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.text,
    cursor: "pointer",
    display: "block",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    fontWeight: 700,
    height: "44px",
    lineHeight: tokens.lineHeight,
    margin: 0,
    padding: 0,
    textAlign: "center",
    width: "100%",
  },
  // Slack's item label block lands 1px above the row it is centred in.
  menuItemLabel: {
    display: "block",
    insetBlockStart: "-1px",
    lineHeight: "28px",
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "hidden",
    position: "relative",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Multi-select picker dialog (measured 2026-09-06): a 520px card centred
  // over a 60% black scrim; 68px header (16/24 padding, 22px/900 title, 36px
  // close button), 14/24 body padding around the token field, 76px footer
  // (20/24 padding) ending in Cancel and Confirm.
  dialogScrim: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    display: "flex",
    inset: 0,
    justifyContent: "center",
    position: "fixed",
    zIndex: 100,
  },
  dialog: {
    backgroundColor: tokens.surfaceRaised,
    borderRadius: tokens.radiusMedium,
    boxShadow: `0 0 0 1px ${tokens.popoverRing}, 0 18px 48px 0 rgba(0, 0, 0, 0.35)`,
    boxSizing: "border-box",
    color: tokens.text,
    display: "flex",
    flexDirection: "column",
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    maxWidth: "calc(100% - 32px)",
    outlineStyle: "none",
    textAlign: "start",
    width: "520px",
  },
  dialogHeader: {
    alignItems: "center",
    boxSizing: "border-box",
    display: "flex",
    gap: "6px",
    height: "68px",
    justifyContent: "space-between",
    paddingBlock: tokens.space4,
    paddingInline: "24px",
  },
  dialogTitle: {
    color: tokens.text,
    flexGrow: 1,
    fontSize: "22px",
    fontWeight: 900,
    lineHeight: "30px",
    margin: 0,
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dialogClose: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.dialogCloseHoverSurface,
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "flex",
    flexShrink: 0,
    height: "36px",
    justifyContent: "center",
    margin: 0,
    padding: 0,
    width: "36px",
  },
  // The body's scrollbar gutter leaves the field 4px short of the end padding.
  dialogBody: {
    paddingBlock: "14px",
    paddingInlineEnd: "28px",
    paddingInlineStart: "24px",
  },
  // The confirm dialog's text: one 22px body line, no vertical padding.
  dialogText: {
    color: tokens.text,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    paddingInline: "24px",
  },
  dialogFooter: {
    alignItems: "center",
    boxSizing: "border-box",
    display: "flex",
    height: "76px",
    justifyContent: "flex-end",
    paddingBlock: "20px",
    paddingInline: "24px",
  },
  dialogButton: {
    flexShrink: 0,
  },
  dialogConfirm: {
    marginInlineStart: tokens.space3,
  },
  // The select's search input covers the face: it draws the pill border, the
  // focus ring while the list is open, and shows its placeholder (the
  // control's label) only then — the aria-hidden face paints the closed
  // value. Slack's `c-select_input` works the same way.
  selectInput: {
    appearance: "none",
    backgroundColor: "transparent",
    borderColor: {
      default: tokens.controlBorder,
      ":focus": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":focus": tokens.focusRing,
    },
    boxSizing: "border-box",
    color: "transparent",
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    insetBlockEnd: 0,
    insetBlockStart: 0,
    insetInlineEnd: 0,
    insetInlineStart: 0,
    lineHeight: "18px",
    margin: 0,
    outlineStyle: "none",
    paddingBlock: tokens.space1,
    paddingInlineEnd: "28px",
    paddingInlineStart: tokens.space2,
    position: "absolute",
    zIndex: 1,
    "::placeholder": {
      color: "transparent",
    },
  },
  // Inside the multi-select summary button the button itself draws the
  // border and ring, so the overlaying input paints nothing.
  selectInputSummary: {
    borderStyle: "none",
    boxShadow: {
      default: "none",
      ":focus": "none",
    },
  },
  selectInputMedium: {
    fontSize: tokens.fontSize,
    paddingInlineEnd: "44px",
    paddingInlineStart: tokens.space3,
  },
  selectInputOpen: {
    color: tokens.text,
    cursor: "text",
    "::placeholder": {
      color: tokens.textTertiary,
    },
  },
  // The multi-select search input sits after the tokens inside the field.
  multiSearchInput: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.text,
    flexGrow: 1,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    margin: 0,
    minWidth: "40px",
    outlineStyle: "none",
    padding: 0,
    "::placeholder": {
      color: tokens.textTertiary,
    },
  },
  selectWrap: {
    display: "inline-flex",
    maxWidth: "100%",
    position: "relative",
    verticalAlign: "top",
    width: "190px",
  },
  // Input blocks stretch selects to the block width.
  selectWrapFull: {
    width: "100%",
  },
  selectWrapModalAccessory: {
    width: "195px",
  },
  // Multi-select accessories are content-sized buttons.
  selectWrapAuto: {
    width: "auto",
  },
  // For single selects the transparent control also draws the pill border so
  // the focus ring can replace it, exactly as the Builder's input does.
  selectNative: {
    appearance: "none",
    backgroundColor: "transparent",
    borderColor: {
      default: tokens.controlBorder,
      ":focus-visible": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":focus-visible": tokens.focusRing,
    },
    color: "transparent",
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    insetBlockEnd: 0,
    insetBlockStart: 0,
    insetInlineEnd: 0,
    insetInlineStart: 0,
    margin: 0,
    outlineStyle: "none",
    padding: 0,
    position: "absolute",
    zIndex: 1,
  },
  // Slack opens a popover for multi selects; the preview keeps the listbox
  // keyboard-operable but invisible (a listbox paints its own selection
  // highlight) and lets the pointer fall through to the face.
  selectNativeMulti: {
    opacity: 0,
    pointerEvents: "none",
  },
  // 190x28 (or full-width) pill: 1px control border, 8px radius, 4px 8px
  // padding, 13px value on a 19.5px line, 20px caret slot 8px after it.
  selectFace: {
    alignItems: "center",
    backgroundColor: tokens.surfaceRaised,
    borderRadius: tokens.radiusMedium,
    boxSizing: "border-box",
    color: tokens.text,
    display: "flex",
    fontSize: tokens.smallFontSize,
    gap: tokens.space2,
    height: "28px",
    lineHeight: "18px",
    paddingBlock: tokens.space1,
    paddingInline: tokens.space2,
    position: "relative",
    width: "100%",
  },
  selectValueOpen: {
    visibility: "hidden",
  },
  selectValue: {
    flexGrow: 1,
    lineHeight: "19.5px",
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Medium select (home tab, modal input blocks; measured 2026-09-06): 36px
  // pill, 12px insets, 15px value on a 22.5px line, caret 12px from the end.
  selectFaceMedium: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "22.5px",
    paddingBlock: 0,
    paddingInline: tokens.space3,
  },
  selectValueMedium: {
    lineHeight: "22.5px",
  },
  // The medium placeholder keeps the 1px inset only horizontally.
  selectPlaceholderMedium: {
    insetBlockStart: 0,
  },
  // The Builder paints placeholders through the hidden text input's
  // ::placeholder: tertiary gray, 1px further in and 1px lower than a value.
  selectPlaceholder: {
    color: tokens.textTertiary,
    insetBlockStart: "1px",
    insetInlineStart: "1px",
    position: "relative",
  },
  // Caret slot 20x20 (Builder caret-down); the glyph brightens to controlText
  // in dark while the value keeps the body tone.
  selectChevron: {
    alignItems: "center",
    color: tokens.controlText,
    display: "flex",
    flexShrink: 0,
    height: "20px",
    justifyContent: "center",
    width: "20px",
  },
  // Multi select in an input block: 36px field, 15px placeholder in the
  // secondary tone, 1px control border, 8px radius, 12px start padding and a
  // 26px end gutter.
  multiField: {
    alignItems: "center",
    boxShadow: {
      default: "none",
      ":focus-within": tokens.focusRing,
    },
    backgroundColor: tokens.surfaceRaised,
    borderColor: {
      default: tokens.controlBorder,
      ":focus-within": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxSizing: "border-box",
    color: tokens.text,
    display: "flex",
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    minHeight: "36px",
    overflowX: "hidden",
    overflowY: "hidden",
    paddingBlock: 0,
    paddingInlineEnd: "26px",
    paddingInlineStart: tokens.space3,
    position: "relative",
    width: "100%",
  },
  // Tokens pull the start padding in to 4px and add 4px under the last row.
  multiFieldWithTokens: {
    paddingBlockEnd: tokens.space1,
    paddingInlineStart: tokens.space1,
  },
  multiPlaceholder: {
    color: tokens.textTertiary,
    overflowX: "hidden",
    overflowY: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  multiTokenRow: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    minWidth: 0,
    width: "100%",
  },
  // 29px token: 1px transparent border, 4px radius, 4px top/start margin,
  // tinted link surface, 15px/700 label on a 26px line with 4px insets.
  multiToken: {
    alignItems: "center",
    backgroundColor: tokens.tokenSurface,
    borderColor: "transparent",
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    color: tokens.controlText,
    display: "inline-flex",
    marginBlockStart: tokens.space1,
    marginInlineStart: tokens.space1,
    paddingInlineEnd: tokens.space1,
    whiteSpace: "nowrap",
  },
  multiTokenLabel: {
    alignItems: "center",
    display: "flex",
    fontWeight: 700,
    height: "27px",
    lineHeight: "26px",
    paddingInline: tokens.space1,
  },
  multiTokenRemove: {
    display: "flex",
    flexShrink: 0,
    height: "18px",
    width: "18px",
  },
  // Multi select as a section accessory: an outline button with 12px insets
  // reading the placeholder or "N selected".
  multiSummaryButton: {
    borderColor: {
      default: tokens.controlBorder,
      ":focus-within": "transparent",
    },
    borderRadius: {
      default: tokens.radiusSmall,
      ":focus-within": tokens.radiusMedium,
    },
    boxShadow: {
      default: "none",
      ":hover": tokens.controlHoverShadow,
      ":focus-within": tokens.focusRing,
    },
    paddingInline: tokens.space3,
    position: "relative",
  },
  // Builder checkbox/radio groups (measured 2026-09-05): a fit-content group
  // no narrower than Slack's 325.33px floor, one 22px row per option plus 8px
  // under every row (the last one included), descriptions on their own 22px
  // body line under the label.
  choiceGroup: {
    borderStyle: "none",
    display: "flex",
    flexDirection: "column",
    margin: 0,
    maxWidth: "calc(100% - 8px)",
    minWidth: CHOICE_GROUP_MIN_WIDTH,
    padding: 0,
    width: "fit-content",
  },
  choice: {
    alignItems: "flex-start",
    display: "flex",
    marginBlockEnd: tokens.space2,
    minHeight: "22px",
  },
  // The label column: Slack pulls the text block up 1px against the control.
  choiceText: {
    minWidth: 0,
    position: "relative",
    insetBlockStart: "-1px",
  },
  choiceDescription: {
    color: tokens.textSecondary,
    display: "block",
  },
  // Radio descriptions use the tertiary tone (measured; checkbox descriptions
  // keep the secondary tone).
  choiceDescriptionRadio: {
    color: tokens.textTertiary,
  },
  // Builder checkbox: 14x14, 4px radius, control border when unchecked and a
  // borderless link-blue fill with a 10px white check when checked; 8px gap
  // to the label, 3px under the row top.
  choiceCheckbox: {
    "::before": {
      backgroundColor: "currentColor",
      content: '""',
      display: "block",
      height: "10px",
      maskImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E\")",
      maskPosition: "center",
      maskRepeat: "no-repeat",
      maskSize: "contain",
      width: "10px",
    },
    alignItems: "center",
    appearance: "none",
    backgroundColor: {
      default: tokens.surfaceRaised,
      ":checked": tokens.checkboxCheckedSurface,
    },
    borderColor: {
      default: tokens.controlBorder,
      ":checked": tokens.checkboxCheckedSurface,
    },
    boxShadow: {
      default: "none",
      ":focus-visible": tokens.checkboxFocusRing,
    },
    outlineStyle: "none",
    // The 10px check is a currentColor-filled mask on ::before (like Slack's
    // own control), so it vanishes while unchecked and takes the theme's
    // check tone once checked.
    color: {
      default: "transparent",
      ":checked": tokens.checkboxCheck,
    },
    display: "flex",
    justifyContent: "center",
    borderRadius: tokens.radiusSmall,
    borderStyle: "solid",
    borderWidth: "1px",
    cursor: "pointer",
    flexShrink: 0,
    height: "14px",
    margin: 0,
    marginBlockStart: "3px",
    marginInlineEnd: tokens.space2,
    width: "14px",
  },
  // Radios stay native (Chrome's 13px accent control, as in the Builder) with
  // a 12px gap to the label and 4px under the row top.
  choiceRadio: {
    flexShrink: 0,
    height: "13px",
    margin: 0,
    marginBlockStart: tokens.space1,
    marginInlineEnd: tokens.space3,
    width: "13px",
  },
  inputBlock: {
    display: "flex",
    flexDirection: "column",
  },
  // Builder (measured 2026-09-05): the label container is 30px tall — a 22px
  // line plus 8px before the control.
  inputLabel: {
    fontWeight: 700,
    marginBlockEnd: tokens.space2,
  },
  // The hint sits in a 22px body line directly under the control; its 13px
  // inline text takes the tertiary tone. Keeping the body strut (instead of a
  // 4px gap plus an 18px block) puts the glyphs where the Builder draws them.
  inputHintLine: {
    lineHeight: tokens.lineHeight,
  },
  inputHint: {
    color: tokens.textTertiary,
  },
  // Builder text inputs (measured 2026-09-05): 28px field, 13px/18px value,
  // padding 8px 8px 7px, 8px radius, the translucent control border, and the
  // link ring in place of the border on keyboard focus. No required asterisk.
  input: {
    "::placeholder": {
      color: tokens.textTertiary,
      opacity: 1,
    },
    backgroundColor: tokens.surfaceRaised,
    borderColor: {
      default: tokens.controlBorder,
      ":focus-visible": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":focus-visible": tokens.focusRing,
    },
    color: tokens.text,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    height: "28px",
    lineHeight: tokens.smallLineHeight,
    outlineStyle: "none",
    paddingBlockEnd: "7px",
    paddingBlockStart: tokens.space2,
    paddingInline: tokens.space2,
    width: "100%",
  },
  // Multiline keeps the 15px/22px message type on a 104px field padded
  // 8px 12px 4px.
  inputMultiline: {
    fontSize: tokens.fontSize,
    height: "auto",
    lineHeight: tokens.lineHeight,
    minHeight: "104px",
    paddingBlockEnd: tokens.space1,
    paddingBlockStart: tokens.space2,
    paddingInline: tokens.space3,
    resize: "vertical",
  },
  inputWithIcon: {
    paddingInlineStart: "28px",
  },
  // Medium text field (home tab, modal input blocks; measured 2026-09-06):
  // 36px, 15px text, padded 4px 12px.
  inputMedium: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "normal",
    paddingBlockEnd: tokens.space1,
    paddingBlockStart: tokens.space1,
    paddingInline: tokens.space3,
  },
  inputWithIconMedium: {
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
  // The medium field's 15px glyph is centred 16px in (a 24px slot 4px in).
  inputIconMedium: {
    insetInlineStart: "7px",
  },
  // Scrollbars are hidden for deterministic rendering across platforms
  // (macOS overlay scrollbars appear nondeterministically in captures).
  tableScroller: {
    maxWidth: "100%",
    overflowX: "auto",
    scrollbarWidth: "none",
  },
  // Slack tables (measured 2026-09-05): content-sized auto layout on a table
  // padded 4px 0 with no border of its own. Every cell draws its end and
  // bottom hairlines, header cells add the top one, first-column cells the
  // start one, and the four outer corners round to 4px on the corner cells.
  // Cells are 28px tall (a minimum: wrapped content grows) with 2px 12px 0
  // padding and 15px/22px text; header text is bold; no fills, no striping.
  table: {
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    marginBlock: 0,
    paddingBlock: tokens.space1,
  },
  tableCell: {
    borderBlockEndColor: tokens.outlineFaint,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
    borderInlineEndColor: tokens.outlineFaint,
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: "1px",
    fontWeight: 400,
    height: "28px",
    // Wrapped cells break between words only (the root's break-word would
    // split a word the column was sized to fit).
    overflowWrap: "normal",
    paddingBlockEnd: 0,
    paddingBlockStart: "2px",
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "top",
    whiteSpace: "nowrap",
  },
  tableHeader: {
    borderBlockStartColor: tokens.outlineFaint,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
    fontWeight: 700,
  },
  tableCellFirstColumn: {
    borderInlineStartColor: tokens.outlineFaint,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: "1px",
  },
  tableCornerTopStart: {
    borderStartStartRadius: tokens.radiusSmall,
  },
  tableCornerTopEnd: {
    borderStartEndRadius: tokens.radiusSmall,
  },
  tableCornerBottomStart: {
    borderEndStartRadius: tokens.radiusSmall,
  },
  tableCornerBottomEnd: {
    borderEndEndRadius: tokens.radiusSmall,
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
  // Builder alert (measured 2026-09-05): 48px fit-content chip, padding
  // 12px 16px inside a 1px border (transparent except the dark default
  // level), 8px radius, 20px glyph then 12px to the 15px/22px message.
  alert: {
    alignItems: "center",
    backgroundColor: tokens.alertDefaultSurface,
    borderColor: tokens.alertDefaultBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxSizing: "border-box",
    color: tokens.controlText,
    columnGap: tokens.space3,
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
    borderColor: "transparent",
  },
  // The info glyph reuses the link blue (measured #1264a3 / #2ba5ce).
  alertIconInfo: {
    color: tokens.link,
  },
  alertWarning: {
    backgroundColor: tokens.alertWarningSurface,
    borderColor: "transparent",
  },
  alertIconWarning: {
    color: tokens.alertWarningIcon,
  },
  alertError: {
    backgroundColor: tokens.alertErrorSurface,
    borderColor: "transparent",
  },
  alertIconError: {
    color: tokens.alertErrorIcon,
  },
  alertSuccess: {
    backgroundColor: tokens.alertSuccessSurface,
    borderColor: "transparent",
  },
  alertIconSuccess: {
    color: tokens.alertSuccessIcon,
  },
  // Builder container (measured 2026-09-05): a 480px card with a faint 1px
  // hairline and 12px radius, 16px above it; header padded 12px with a 12px
  // gap between the title group and the trailing 15px caret; title 15px/700
  // on a 22.5px line, subtitle 13px on a 16.25px line in the secondary tone;
  // child blocks inset 12px with the first child's frame overlapping the
  // header's bottom padding by 4px.
  container: {
    backgroundColor: tokens.surfaceRaised,
    borderColor: tokens.outlineFaint,
    borderRadius: tokens.radiusLarge,
    borderStyle: "solid",
    borderWidth: "1px",
    display: "flex",
    flexDirection: "column",
    marginBlockStart: tokens.space4,
    maxWidth: "100%",
    overflow: "hidden",
    width: "480px",
  },
  containerHeader: {
    alignItems: "center",
    color: tokens.text,
    cursor: "pointer",
    display: "flex",
    gap: tokens.space3,
    padding: tokens.space3,
  },
  containerHeaderStatic: {
    cursor: "default",
  },
  containerTitleGroup: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
  },
  containerTitle: {
    color: tokens.controlText,
    fontWeight: 700,
    lineHeight: "22.5px",
  },
  containerSubtitle: {
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    lineHeight: "16.25px",
  },
  // Collapsible marker at the end of the header; base.css hides the native
  // <summary> triangle and rotates this caret when the <details> host is open.
  containerChevron: {
    alignItems: "center",
    color: tokens.text,
    display: "flex",
    flexShrink: 0,
    marginInlineStart: tokens.space2,
  },
  containerHeaderDivider: {
    borderBlockEndColor: tokens.outlineFaint,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
    marginBlockEnd: tokens.space3,
  },
  // The Builder pulls the child renderer up 4px to cancel the first child
  // frame's padding. A collapsible body has an animated explicit height, so
  // the pull is a relative offset that keeps the box; a static body shrinks
  // by the same 4px (a negative margin).
  containerBody: {
    display: "flex",
    flexDirection: "column",
    insetBlockStart: "-4px",
    paddingBlockEnd: tokens.space3,
    paddingBlockStart: 0,
    paddingInline: tokens.space3,
    position: "relative",
  },
  containerBodyStatic: {
    insetBlockStart: 0,
    marginBlockStart: "-4px",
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
  // A blank markdown line becomes an 8px spacer inside Slack's rich text
  // (padding, so neighbouring block margins add to it instead of collapsing).
  mdSpacerAfter: {
    paddingBlockEnd: tokens.space2,
  },
  // Markdown headings become header blocks with 4px margins on both sides
  // (unlike standalone header blocks, they never take the 15px top margin).
  mdHeading: {
    marginBlockEnd: tokens.space1,
    marginBlockStart: tokens.space1,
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
  // Chart text is brighter than body text in the dark theme (#f8f8f8 vs
  // #d1d2d3) — title, axis titles and legend alike (measured 2026-09-06).
  chartTitle: {
    color: tokens.chartText,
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
    color: tokens.chartText,
    display: "block",
    userSelect: "none",
  },
  chartGridline: {
    stroke: tokens.outlineFaint,
  },
  // Slack's tick labels render without kerning ("Jan" measures 19.6px, the
  // kerned run 18.9px).
  chartTickText: {
    fill: tokens.chartTickText,
    fontFamily: tokens.chartTickFontFamily,
    fontSize: tokens.smallFontSize,
    textRendering: "optimizeLegibility",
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
    color: tokens.chartText,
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
  // Slack rotates a horizontal text box (`rotate: -90deg`) rather than using
  // a vertical writing mode; the two rasterize glyphs differently.
  chartYAxisLabelText: {
    color: tokens.chartText,
    flexShrink: 0,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    lineHeight: tokens.smallLineHeight,
    rotate: "-90deg",
    whiteSpace: "nowrap",
  },
  chartLegend: {
    alignItems: "center",
    color: tokens.chartText,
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
  // Builder data_table (measured 2026-09-05, light/dark): 44px header bar
  // (15px/900 title, three 28px bordered icon buttons 8px apart), then a
  // 12px-radius sunken band padded 0 4px holding a 36px header row of 28px
  // sort buttons, 48px body rows on one card (outer hairline only, 8px
  // corners), and a 32px pagination footer.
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
    color: tokens.controlText,
    flexGrow: 1,
    fontWeight: 900,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Slack's c-filter_input (measured 2026-09-06): 28px, radius 8, control
  // border, 4px insets; 256px in the header bar; focused, the link-blue ring.
  dataTableFilter: {
    alignItems: "center",
    position: "relative",
    backgroundColor: tokens.surfaceRaised,
    // Focused, the ring stands in for the border.
    borderColor: {
      default: tokens.controlBorder,
      ":focus-within": "transparent",
    },
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    boxShadow: {
      default: "none",
      ":focus-within": tokens.focusRing,
    },
    boxSizing: "border-box",
    color: tokens.text,
    display: "flex",
    flexShrink: 0,
    fontSize: tokens.smallFontSize,
    height: "28px",
    paddingInline: tokens.space1,
    width: "256px",
  },
  dataTableFilterFill: {
    width: "100%",
  },
  // The 20px search glyph slot before the input.
  dataTableFilterIcon: {
    alignItems: "center",
    color: tokens.text,
    display: "flex",
    flexShrink: 0,
    height: "20px",
    justifyContent: "center",
    width: "20px",
  },
  dataTableFilterInput: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.text,
    flexGrow: 1,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    height: "16px",
    lineHeight: "16px",
    minWidth: 0,
    outline: "none",
    paddingBlock: 0,
    paddingInline: tokens.space1,
    "::placeholder": {
      color: tokens.textTertiary,
    },
  },
  // The underlined 13px "Clear" link, 8px from the field's end.
  dataTableFilterClear: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.textTertiary,
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    // 8px from the field's outer end and 5px under its outer top (the
    // offsets are from the padding box, inside the 1px border).
    insetBlockStart: "4px",
    insetInlineEnd: "7px",
    lineHeight: tokens.smallLineHeight,
    padding: 0,
    position: "absolute",
    textDecorationLine: "underline",
  },
  // Filter matches wear Slack's c-mrkdwn__highlight tint.
  dataTableHighlight: {
    backgroundColor: tokens.filterHighlight,
    color: tokens.filterHighlightText,
  },
  dataTableMoreWrap: {
    display: "inline-flex",
    position: "relative",
  },
  dataTableIconButton: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": tokens.iconButtonHoverSurface,
    },
    borderColor: tokens.controlBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
    color: {
      default: tokens.textSecondary,
      ":hover": tokens.controlText,
    },
    cursor: "pointer",
    display: "inline-flex",
    flexShrink: 0,
    height: "28px",
    justifyContent: "center",
    paddingBlock: 0,
    paddingInline: 0,
    width: "28px",
  },
  // The band keeps its full height (header, page_size rows, footer) on every
  // page; the footer stays pinned to its bottom.
  dataTableBand: {
    backgroundColor: tokens.sunkenBand,
    borderRadius: tokens.radiusLarge,
    display: "flex",
    flexDirection: "column",
    paddingInline: tokens.space1,
  },
  // Without a pagination row the Builder keeps a 4px strip under the last
  // row (measured 136px container for header + two 48px rows).
  dataTableBandUnpaginated: {
    paddingBlockEnd: tokens.space1,
  },
  // Slack lays the grid out with equal columns.
  dataTableTable: {
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: tokens.fontSize,
    lineHeight: tokens.lineHeight,
    tableLayout: "fixed",
    width: "100%",
  },
  dataTableTh: {
    color: tokens.textSecondary,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    height: "36px",
    lineHeight: tokens.smallLineHeight,
    padding: 0,
    textAlign: "start",
    verticalAlign: "middle",
  },
  // Header labels sit in a 28px sort button (`padding: 0 12px`, 4px gap) that
  // grows a 16px arrow once the column is sorted; its menu hangs flush below.
  dataTableSortWrap: {
    display: "block",
    position: "relative",
  },
  dataTableSortButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: "inherit",
    cursor: "pointer",
    display: "flex",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    fontWeight: 700,
    gap: tokens.space1,
    height: "28px",
    lineHeight: tokens.smallLineHeight,
    margin: 0,
    paddingBlock: 0,
    paddingInline: tokens.space3,
    textAlign: "start",
    width: "100%",
  },
  dataTableSortLabel: {
    display: "block",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dataTableSortArrow: {
    display: "flex",
    flexShrink: 0,
    height: "16px",
    width: "16px",
  },
  // The full-screen view's header row is its own 50px box: the tinted band,
  // a control-border hairline all round, radius 8; the body card hangs off it
  // without a top border, its rows parted by faint dividers.
  dataTableThFullscreen: {
    backgroundColor: tokens.sunkenBand,
    borderBlockColor: tokens.controlBorder,
    borderBlockStyle: "solid",
    borderBlockWidth: "1px",
    height: "50px",
  },
  dataTableThFullscreenFirst: {
    borderEndStartRadius: tokens.radiusMedium,
    borderInlineStartColor: tokens.controlBorder,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: "1px",
    borderStartStartRadius: tokens.radiusMedium,
  },
  dataTableThFullscreenLast: {
    borderEndEndRadius: tokens.radiusMedium,
    borderInlineEndColor: tokens.controlBorder,
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: "1px",
    borderStartEndRadius: tokens.radiusMedium,
  },
  dataTableTdDivided: {
    borderBlockStartColor: tokens.outlineFaint,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
  },
  dataTableTdFiller: {
    height: "48px",
    padding: 0,
  },
  dataTableTdDividedTall: {
    height: "49px",
  },
  dataTableTdTall: {
    height: "50px",
  },
  // Row-header cells are <th scope="row"> for semantics but Slack paints them
  // like any other cell (regular weight).
  // Cell text sits 13px under the cell's top edge whether or not the row also
  // carries a bottom border (a one-row page), so it is padded, not centred.
  dataTableTd: {
    backgroundColor: tokens.surfaceRaised,
    color: tokens.controlText,
    fontWeight: 400,
    height: "48px",
    paddingBlockEnd: 0,
    paddingBlockStart: "13px",
    paddingInline: tokens.space3,
    textAlign: "start",
    verticalAlign: "top",
  },
  dataTableTdFirstRow: {
    borderBlockStartColor: tokens.controlBorder,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: "1px",
  },
  dataTableTdLastRow: {
    borderBlockEndColor: tokens.controlBorder,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: "1px",
  },
  dataTableTdFirstColumn: {
    borderInlineStartColor: tokens.controlBorder,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: "1px",
  },
  dataTableTdLastColumn: {
    borderInlineEndColor: tokens.controlBorder,
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: "1px",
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
  // 32px footer: 20px controls 4px apart, chevrons at half opacity when
  // disabled, the current page filled primary.
  dataTablePagination: {
    alignItems: "center",
    color: tokens.textSecondary,
    display: "flex",
    fontSize: tokens.smallFontSize,
    justifyContent: "center",
    lineHeight: tokens.smallLineHeight,
    marginBlockStart: "auto",
    paddingBlock: "6px",
  },
  // A filter that leaves one page hides the pager but keeps the footer.
  dataTablePaginationHidden: {
    visibility: "hidden",
  },
  // "View <caption>" dialog (measured 2026-09-06): inset 28px from every
  // viewport edge, at most 1280px wide; 70px title bar; 28px side padding.
  dataTableDialog: {
    display: "flex",
    flexDirection: "column",
    height: "calc(100vh - 56px)",
    maxWidth: "1280px",
    overflow: "hidden",
    width: "calc(100vw - 56px)",
  },
  dataTableDialogHeader: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    height: "70px",
    paddingBlock: "20px",
    paddingInlineEnd: "76px",
    paddingInlineStart: "28px",
    position: "relative",
  },
  dataTableDialogClose: {
    insetBlockStart: "20px",
    insetInlineEnd: "20px",
    position: "absolute",
  },
  dataTableDialogBody: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    paddingInline: "28px",
  },
  dataTableDialogFilter: {
    flexShrink: 0,
    paddingBlockEnd: tokens.space2,
  },
  dataTableDialogGrid: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
  },
  dataTablePageChevron: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusMedium,
    borderStyle: "none",
    color: tokens.textSecondary,
    cursor: "pointer",
    display: "inline-flex",
    height: "20px",
    justifyContent: "center",
    opacity: {
      default: 1,
      ":disabled": 0.5,
    },
    paddingBlock: 0,
    paddingInline: 0,
    width: "20px",
  },
  dataTablePageChevronNext: {
    marginInlineStart: tokens.space1,
  },
  dataTablePageButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusSmall,
    borderStyle: "none",
    color: tokens.pageText,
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
  // Rich text entity "slugs" (canvas, list record, message, workflow, file,
  // work object), measured in the Builder 2026-09-06: an inline chip with
  // `padding: 1px 2px`, radius 3px, a 15px glyph 4px before the label. Grey
  // unless the reference carries a URL, which turns it link-blue.
  slug: {
    backgroundColor: tokens.slugSurface,
    borderRadius: "3px",
    color: tokens.slugText,
    paddingBlock: "1px",
    paddingInline: "2px",
    textDecorationLine: "none",
  },
  slugLink: {
    backgroundColor: {
      default: tokens.mentionSurface,
      ":hover": tokens.mentionHoverSurface,
    },
    color: {
      default: tokens.link,
      ":hover": tokens.mentionHoverText,
    },
  },
  slugIcon: {
    display: "inline-block",
    height: "15px",
    marginInlineEnd: tokens.space1,
    verticalAlign: "-1.875px",
    width: "15px",
  },
  // Work objects show a 16px app icon on a 2px radius.
  slugAppIcon: {
    borderRadius: "2px",
    height: "16px",
    width: "16px",
  },
  // The greyed member chip Slack uses for canvas user mentions.
  mentionMuted: {
    backgroundColor: {
      default: tokens.slugSurface,
      ":hover": tokens.slugSurface,
    },
    color: {
      default: tokens.slugText,
      ":hover": tokens.slugText,
    },
  },
  // Tag chips: inline-flex, 24px tall, `padding: 0 4px`, radius 4px.
  tag: {
    alignItems: "center",
    backgroundColor: tokens.tagSurface,
    borderRadius: "4px",
    color: tokens.slugText,
    columnGap: tokens.space1,
    display: "inline-flex",
    height: "24px",
    paddingInline: tokens.space1,
  },
  // Citation chips: a 12px/17.6px inline-flex pill (`padding: 1px 2px`,
  // radius 3px) on the mention surface, vertically centred in the line, whose
  // bold index, separator, glyph and label sit 4px apart.
  citation: {
    alignItems: "center",
    backgroundColor: {
      default: tokens.mentionSurface,
      ":hover": tokens.mentionHoverSurface,
    },
    borderRadius: "3px",
    color: {
      default: tokens.link,
      ":hover": tokens.mentionHoverText,
    },
    display: "inline-flex",
    fontSize: "12px",
    lineHeight: "17.6px",
    // Slack leaves 4px under the pill; middle alignment then lifts it 2px.
    marginBlockEnd: tokens.space1,
    paddingBlock: "1px",
    paddingInline: "2px",
    textDecorationLine: "none",
    verticalAlign: "middle",
  },
  citationContents: {
    alignItems: "center",
    columnGap: tokens.space1,
    display: "flex",
  },
  citationIndex: {
    fontWeight: 700,
  },
  citationGlyph: {
    display: "block",
    height: "12px",
    width: "12px",
  },
  // Memory citations sit inside an unstyled 4px-padded button that opens the
  // memory peek; the wrapper keeps the same box without the behaviour.
  citationButton: {
    alignItems: "center",
    borderRadius: "2px",
    display: "inline-flex",
    paddingInline: tokens.space1,
    verticalAlign: "middle",
  },
  citationLink: {
    display: "block",
  },
  citationLinkInline: {
    display: "inline",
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
  // Video block (measured 2026-09-05): 8px padding around a byline row, the
  // description, the title row with its collapse caret, and a fixed 360x283
  // poster box (whatever the thumbnail's ratio) that letterboxes on black.
  video: {
    paddingBlock: tokens.space2,
  },
  // The byline's own ink paints the " | " between provider and author.
  videoByline: {
    color: tokens.border,
    lineHeight: tokens.lineHeight,
  },
  videoProvider: {
    color: tokens.contextText,
  },
  // A 16px icon on the middle line with a 3px bottom margin, which lifts the
  // 22px row to Slack's 22.7px.
  videoProviderIcon: {
    borderRadius: "2px",
    height: "16px",
    marginBlockEnd: "3px",
    marginInlineEnd: tokens.space2,
    verticalAlign: "middle",
    width: "16px",
  },
  videoProviderName: {
    color: tokens.text,
    fontWeight: 900,
  },
  videoAuthor: {
    color: tokens.contextText,
  },
  videoDescription: {
    color: tokens.text,
    lineHeight: tokens.lineHeight,
  },
  videoTitleRow: {
    color: tokens.text,
    lineHeight: tokens.lineHeight,
  },
  videoTitle: {
    color: tokens.text,
  },
  // A space then the caret button, so the trigger sits 3.84px after the title.
  videoTrigger: {
    whiteSpace: "pre",
  },
  videoRow: {
    paddingInlineEnd: "24px",
  },
  videoFrame: {
    aspectRatio: "360 / 283",
    backgroundColor: tokens.posterBacking,
    maxWidth: "100%",
    position: "relative",
    width: "360px",
  },
  videoPoster: {
    height: "100%",
    inset: 0,
    objectFit: "contain",
    position: "absolute",
    width: "100%",
  },
  videoOverlay: {
    color: tokens.posterInk,
    display: "flex",
    flexDirection: "column",
    inset: 0,
    justifyContent: "flex-end",
    position: "absolute",
  },
  // The play link covers the poster; hovering anywhere on it shows Slack's
  // bottom shade.
  videoPlayHit: {
    backgroundImage: {
      default: "none",
      ":hover": tokens.posterShade,
    },
    borderRadius: {
      default: "4px",
      ":focus-visible": tokens.radiusMedium,
    },
    boxShadow: {
      default: "none",
      ":focus-visible": tokens.focusRing,
    },
    inset: 0,
    outlineStyle: "none",
    position: "absolute",
  },
  videoControls: {
    padding: "16px",
    pointerEvents: "none",
    position: "relative",
  },
  videoPlayPill: {
    alignItems: "center",
    backgroundColor: tokens.posterScrim,
    borderRadius: "4px",
    color: tokens.posterInk,
    display: "inline-flex",
    fontSize: tokens.fontSize,
    fontWeight: 700,
    lineHeight: tokens.lineHeight,
    paddingBlock: tokens.space1,
    paddingInlineEnd: tokens.space2,
    paddingInlineStart: "6px",
  },
  videoPlayLabel: {
    marginInlineStart: tokens.space2,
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
