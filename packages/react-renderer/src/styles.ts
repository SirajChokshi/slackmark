import * as stylex from "@stylexjs/stylex";
import { composerVars, tokens } from "./tokens.stylex.js";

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
  | "fileInputFieldset"
  | "fileInputLabel"
  | "composerToolbar"
  | "composerToolbarButton"
  | "composerSeparator"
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
  | "mentionMuted"
  | "tag"
  | "citation"
  | "citationButton"
  | "citationGlyph"
  | "citationLink"
  | "citationLinkInline"
  | "richBorder"
  | "richSection"
  | "richSectionCompact"
  | "richText"
  | "richTextCompact"
  | "root"
  | "iconButton"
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
  accessory: {
    flexShrink: 0,
    marginBlockEnd: tokens.space1,
  },
  sectionModal: {
    gap: tokens.space3,
    marginBlockEnd: 0,
    marginBlockStart: 0,
  },
  accessoryModal: {
    marginBlockEnd: 0,
  },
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
  imageBlockModal: {
    marginBlock: 0,
    textAlign: "center",
  },
  imageBlockMediaCentred: {
    display: "flex",
    justifyContent: "center",
  },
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
  fileInputFieldset: {
    marginBlockEnd: tokens.space5,
  },
  fileInputLabel: {
    alignItems: "center",
    borderColor: {
      default: tokens.controlBorder,
      ":focus-within": "transparent",
    },
    boxShadow: {
      default: "none",
      ":hover": tokens.controlHoverShadow,
      ":focus-within": tokens.focusRing,
    },
    display: "inline-flex",
    gap: tokens.space1,
  },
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
    [composerVars.toolbarButtonOpacity]: {
      default: "0.3",
      ":focus-within": "1",
    },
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
  composerToolbarButton: {
    opacity: composerVars.toolbarButtonOpacity,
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
    paddingInlineEnd: tokens.space1,
    paddingInlineStart: "6px",
  },
  composerFooterButton: {
    color: tokens.textSecondary,
    marginBlockEnd: "2px",
    position: "relative",
  },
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
  actions: {
    alignItems: "flex-end",
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space2,
    marginBlockEnd: tokens.space1,
    paddingBlockStart: tokens.space3,
  },
  actionsCell: {
    display: "contents",
  },
  actionsCellFull: {
    display: "block",
    flexBasis: "100%",
  },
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
  controlFill: {
    maxWidth: "none",
    width: "100%",
  },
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
  buttonMore: {
    paddingInline: tokens.space3,
  },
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
  overflowButtonMedium: {
    width: "31px",
  },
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
  pickerTime: {
    paddingInlineEnd: "28px",
    paddingInlineStart: "28px",
    width: "190px",
  },
  pickerLarge: {
    fontSize: tokens.fontSize,
    height: "36px",
    lineHeight: "22.5px",
    paddingInlineEnd: "32px",
    paddingInlineStart: "32px",
    width: "100%",
  },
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
  pickerLabelDate: {
    insetBlockStart: "1px",
  },
  pickerLabelTime: {
    insetBlockStart: "-1px",
  },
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
    paddingInlineEnd: "36px",
    width: "256px",
  },
  dateTimeNote: {
    color: tokens.contextText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    marginBlockStart: tokens.space1,
    whiteSpace: "nowrap",
  },
  iconButton: {
    borderRadius: tokens.radiusSmall,
    height: "32px",
    // Icon-only controls must not inherit the 56px text-button floor
    // (overflowButton already resets to 30px).
    minWidth: 0,
    paddingInline: tokens.space2,
  },
  // Flex slot that keeps a decorative icon glyph centered and unsquished.
  iconSlot: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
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
  listOptionActive: {
    backgroundColor: tokens.listActiveSurface,
    color: "#ffffff",
  },
  listOptionActiveMulti: {
    backgroundColor: tokens.listActiveMultiSurface,
  },
  listOptionSelected: {
    color: tokens.listSelectedText,
  },
  listOptionMuted: {
    color: tokens.listMutedText,
  },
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
  listOptionShortcut: {
    display: "block",
    flexShrink: 0,
    marginInlineStart: tokens.space4,
  },
  menuPopover: {
    backgroundColor: tokens.menuSurface,
    borderRadius: tokens.radiusSmall,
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
  menuHeader: {
    color: tokens.listMutedText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
    paddingBlock: tokens.space1,
    paddingInline: "24px",
  },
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
  pickerWrap: {
    display: "inline-flex",
    position: "relative",
    verticalAlign: "top",
  },
  pickerWrapFull: {
    width: "100%",
  },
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
  pickerTrigger: {
    backgroundColor: "transparent",
    borderStyle: "none",
    cursor: "pointer",
    height: "28px",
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
  dateInput: {
    paddingInlineEnd: "24px",
  },
  dateInputMedium: {
    paddingInlineEnd: "36px",
    paddingInlineStart: "32px",
  },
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
    outlineStyle: "none",
    padding: tokens.space4,
    position: "absolute",
    textAlign: "start",
    width: "349px",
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
    margin: "-1px",
    padding: "10px",
    position: "relative",
    textAlign: "center",
    width: "44px",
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
  dialogBody: {
    paddingBlock: "14px",
    paddingInlineEnd: "28px",
    paddingInlineStart: "24px",
  },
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
  selectWrapFull: {
    width: "100%",
  },
  selectWrapModalAccessory: {
    width: "195px",
  },
  selectWrapAuto: {
    width: "auto",
  },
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
  selectPlaceholderMedium: {
    insetBlockStart: 0,
  },
  selectPlaceholder: {
    color: tokens.textTertiary,
    insetBlockStart: "1px",
    insetInlineStart: "1px",
    position: "relative",
  },
  selectChevron: {
    alignItems: "center",
    color: tokens.controlText,
    display: "flex",
    flexShrink: 0,
    height: "20px",
    justifyContent: "center",
    width: "20px",
  },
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
  choiceGroup: {
    borderStyle: "none",
    display: "flex",
    flexDirection: "column",
    margin: 0,
    maxWidth: "calc(100% - 8px)",
    minWidth: "325.33px",
    padding: 0,
    width: "fit-content",
  },
  choice: {
    alignItems: "flex-start",
    display: "flex",
    marginBlockEnd: tokens.space2,
    minHeight: "22px",
  },
  choiceText: {
    minWidth: 0,
    position: "relative",
    insetBlockStart: "-1px",
  },
  choiceDescription: {
    color: tokens.textSecondary,
    display: "block",
  },
  choiceDescriptionRadio: {
    color: tokens.textTertiary,
  },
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
  inputLabel: {
    fontWeight: 700,
    marginBlockEnd: tokens.space2,
  },
  inputHintLine: {
    lineHeight: tokens.lineHeight,
  },
  inputHint: {
    color: tokens.textTertiary,
  },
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
  cardSubtext: {
    color: tokens.fadedText,
    fontSize: tokens.smallFontSize,
    lineHeight: tokens.smallLineHeight,
  },
  cardActions: {
    columnGap: tokens.space2,
    display: "flex",
    justifyContent: "flex-end",
  },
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
  alert: {
    alignItems: "center",
    backgroundColor: tokens.alertDefaultSurface,
    borderColor: tokens.alertDefaultBorder,
    borderRadius: tokens.radiusMedium,
    borderStyle: "solid",
    borderWidth: "1px",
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
    display: "flex",
    gap: tokens.space3,
    padding: tokens.space3,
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
  toggleBarHost: {
    marginBlock: tokens.space2,
  },
  toggleBar: {
    alignItems: "flex-start",
    backgroundColor: "transparent",
    borderRadius: tokens.radiusLarge,
    color: tokens.text,
    display: "flex",
    height: "22.5px",
    padding: 0,
    width: "fit-content",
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
  toggleBarButton: {
    borderStyle: "none",
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    margin: 0,
    outlineStyle: "none",
    textAlign: "start",
  },
  toggleBarContent: {
    color: tokens.textTertiary,
    fontSize: tokens.smallFontSize,
    lineHeight: "19.0668px",
  },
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
    display: {
      default: "flex",
      ":is([hidden])": "none",
    },
    flexDirection: "column",
    gap: tokens.space1,
  },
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
  mdSpacerAfter: {
    paddingBlockEnd: tokens.space2,
  },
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
  dataTableFilter: {
    alignItems: "center",
    position: "relative",
    backgroundColor: tokens.surfaceRaised,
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
  dataTableFilterClear: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: tokens.textTertiary,
    cursor: "pointer",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.smallFontSize,
    insetBlockStart: "4px",
    insetInlineEnd: "7px",
    lineHeight: tokens.smallLineHeight,
    padding: 0,
    position: "absolute",
    textDecorationLine: "underline",
  },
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
  dataTableBand: {
    backgroundColor: tokens.sunkenBand,
    borderRadius: tokens.radiusLarge,
    display: "flex",
    flexDirection: "column",
    paddingInline: tokens.space1,
  },
  dataTableBandUnpaginated: {
    paddingBlockEnd: tokens.space1,
  },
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
  dataTablePaginationHidden: {
    visibility: "hidden",
  },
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
  slug: {
    backgroundColor: tokens.slugSurface,
    borderRadius: "3px",
    color: tokens.slugText,
    paddingBlock: "1px",
    paddingInline: "2px",
    textDecorationLine: "none",
  },
  slugIcon: {
    display: "inline-block",
    height: "15px",
    marginInlineEnd: tokens.space1,
    verticalAlign: "-1.875px",
    width: "15px",
  },
  slugAppIcon: {
    borderRadius: "2px",
    height: "16px",
    width: "16px",
  },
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
    columnGap: tokens.space1,
    display: "inline-flex",
    fontSize: "12px",
    lineHeight: "17.6px",
    marginBlockEnd: tokens.space1,
    paddingBlock: "1px",
    paddingInline: "2px",
    textDecorationLine: "none",
    verticalAlign: "middle",
  },
  citationGlyph: {
    display: "block",
    height: "12px",
    width: "12px",
  },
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
  video: {
    paddingBlock: tokens.space2,
  },
  videoByline: {
    color: tokens.border,
    lineHeight: tokens.lineHeight,
  },
  videoProvider: {
    color: tokens.contextText,
  },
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
