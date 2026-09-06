import * as stylex from "@stylexjs/stylex";

type TokenName =
  | "alertDefaultBorder"
  | "alertDefaultIcon"
  | "alertDefaultSurface"
  | "alertErrorIcon"
  | "alertErrorSurface"
  | "alertInfoSurface"
  | "alertSuccessIcon"
  | "alertSuccessSurface"
  | "alertWarningIcon"
  | "alertWarningSurface"
  | "border"
  | "borderStrong"
  | "broadcastSurface"
  | "broadcastText"
  | "buttonDangerSurface"
  | "buttonHoverSurface"
  | "buttonPrimarySurface"
  | "cardBorder"
  | "chartAreaFallbackOpacity"
  | "chartSeries1"
  | "chartSeries2"
  | "chartSeries3"
  | "chartSeries4"
  | "chartSeries5"
  | "chartSeries6"
  | "chartSeries7"
  | "chartSeries8"
  | "chartSeries9"
  | "chartSeries10"
  | "chartSeries11"
  | "chartSeries12"
  | "chartSeriesTint1"
  | "chartSeriesTint2"
  | "chartSeriesTint3"
  | "chartSeriesTint4"
  | "chartSeriesTint5"
  | "chartSeriesTint6"
  | "chartTickFontFamily"
  | "chartText"
  | "chartTickText"
  | "checkboxBorder"
  | "checkboxCheck"
  | "checkboxCheckedSurface"
  | "checkboxFocusRing"
  | "codeLabelText"
  | "codePanelBorder"
  | "codeText"
  | "codeBorder"
  | "controlBorder"
  | "controlHoverShadow"
  | "controlText"
  | "composerBorder"
  | "composerSurface"
  | "composerToolbarSurface"
  | "contextText"
  | "danger"
  | "fadedText"
  | "focusRing"
  | "fontFamily"
  | "fontSize"
  | "filterHighlight"
  | "filterHighlightText"
  | "highlight"
  | "iconButtonHoverSurface"
  | "imageEdge"
  | "info"
  | "inlineCodeSurface"
  | "largeFontSize"
  | "largeLineHeight"
  | "lineHeight"
  | "dialogCloseHoverSurface"
  | "keyboardKeyShadow"
  | "keyboardKeySurface"
  | "keyboardKeyText"
  | "link"
  | "listActiveMultiSurface"
  | "listActiveSurface"
  | "listMutedText"
  | "listOptionText"
  | "listSelectedText"
  | "listSurface"
  | "menuItemText"
  | "menuShadow"
  | "menuSurface"
  | "planLine"
  | "popoverRing"
  | "linkHover"
  | "mentionHoverSurface"
  | "mentionHoverText"
  | "mentionSurface"
  | "monoFamily"
  | "outlineFaint"
  | "pageText"
  | "posterBacking"
  | "posterInk"
  | "posterScrim"
  | "posterShade"
  | "primary"
  | "quoteBar"
  | "radiusControl"
  | "radiusLarge"
  | "radiusMedium"
  | "radiusSmall"
  | "selectionSurface"
  | "slugSurface"
  | "slugText"
  | "tagSurface"
  | "shadow"
  | "smallFontSize"
  | "smallLineHeight"
  | "space1"
  | "space2"
  | "space3"
  | "space4"
  | "space5"
  | "success"
  | "sunkenBand"
  | "surface"
  | "surfaceRaised"
  | "surfaceSunken"
  | "text"
  | "textSecondary"
  | "textTertiary"
  | "tooltipSurface"
  | "tooltipText"
  | "tokenSurface"
  | "warning";

type TokenValues = Readonly<Record<TokenName, string>>;

export const tokens: stylex.VarGroup<TokenValues> = stylex.defineVars({
  surface: "#ffffff",
  surfaceRaised: "#ffffff",
  surfaceSunken: "#f8f8f8",
  text: "#1d1c1d",
  textSecondary: "#616061",
  fadedText: "rgba(29, 28, 29, 0.7)",
  contextText: "#616061",
  link: "#1264a3",
  dialogCloseHoverSurface: "#eaeaea",
  keyboardKeyShadow: "rgba(94, 93, 96, 0.13) 0 -1px 0 0 inset",
  keyboardKeySurface: "#eaeaea",
  keyboardKeyText: "#1d1c1d",
  listActiveMultiSurface: "rgba(29, 28, 29, 0.06)",
  listActiveSurface: "#1264a3",
  listMutedText: "rgba(29, 28, 29, 0.7)",
  listOptionText: "#1d1c1d",
  listSelectedText: "#1264a3",
  listSurface: "#f8f8f8",
  menuItemText: "#1d1c1d",
  menuShadow: "0 4px 12px 0 rgba(0, 0, 0, 0.12)",
  menuSurface: "#ffffff",
  popoverRing: "rgba(29, 28, 29, 0.13)",
  planLine: "#eaeaea",
  linkHover: "#0b4c8c",
  border: "#dddddd",
  borderStrong: "#b7b7b7",
  cardBorder: "#eaeaea",
  outlineFaint: "rgba(94, 93, 96, 0.13)",
  // Inactive data_table page numbers (measured 2026-09-05).
  pageText: "rgba(29, 28, 29, 0.7)",
  // Slack's tertiary content tone: select placeholders and input hints
  // (measured 2026-09-05).
  textTertiary: "#5e5d60",
  tooltipSurface: "#1d1c1d",
  tooltipText: "#ffffff",
  quoteBar: "#dddddd",
  sunkenBand: "rgba(29, 28, 29, 0.06)",
  primary: "#007a5a",
  danger: "#e01e5a",
  // Builder buttons (measured 2026-09-05): outline hovers/presses onto the
  // sunken tone, primary/danger keep their fill and only gain the hover
  // shadow; dark filled buttons use lighter fills than the light palette.
  buttonHoverSurface: "#f8f8f8",
  buttonPrimarySurface: "#007a5a",
  buttonDangerSurface: "#e01e5a",
  controlHoverShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.098), 0 1px 2px -1px rgba(0, 0, 0, 0.098)",
  // Keyboard focus ring: 1px link ring plus a 5px 30% halo, border hidden.
  focusRing: "0 0 0 1px #1264a3, 0 0 0 5px rgba(18, 100, 163, 0.3)",
  // Image block previews carry a 1px inset hairline at 10% black in both
  // themes (measured 2026-09-05).
  imageEdge: "rgba(0, 0, 0, 0.1)",
  // Rich text input composer (measured 2026-09-05): a raised card with a faint
  // border and a sunken formatting bar; dark uses its own #222529 surface.
  composerSurface: "#ffffff",
  composerBorder: "rgba(29, 28, 29, 0.13)",
  composerToolbarSurface: "#f8f8f8",
  // Slack's highlight tone (the image/video caption caret): the link blue in
  // light, a brighter #1d9bd1 in dark (measured 2026-09-05).
  highlight: "#1264a3",
  filterHighlight: "rgba(255, 198, 0, 0.18)",
  filterHighlightText: "#1d1c1d",
  // Video posters (measured 2026-09-05, both themes): black letterbox backing,
  // white controls on an 80% ink scrim, and a hover shade fading to 70% ink.
  posterBacking: "#000000",
  posterInk: "#ffffff",
  posterScrim: "rgba(29, 28, 29, 0.8)",
  posterShade: "linear-gradient(rgba(29, 28, 29, 0), rgba(29, 28, 29, 0.7) 70%)",
  warning: "#ecb22e",
  info: "#1d9bd1",
  success: "#2eb67d",
  // Markdown task checkboxes ring at 75% of the body ink (measured golden).
  checkboxBorder: "rgba(29, 28, 29, 0.75)",
  // Checked Block Kit checkbox fill and check glyph (measured 2026-09-05).
  checkboxCheck: "#ffffff",
  checkboxCheckedSurface: "#1264a3",
  // Checkbox keyboard focus: a 3px link ring plus a 2px 30% halo (buttons and
  // fields use the 1px + 5px ring instead).
  checkboxFocusRing: "0 0 0 3px #1264a3, 0 0 0 5px rgba(18, 100, 163, 0.3)",
  // Code-panel language label gray (measured #7c7a7f light, #797c81 dark).
  codeLabelText: "#7c7a7f",
  // Code-panel hairline (measured 2026-09-05).
  codePanelBorder: "rgba(29, 28, 29, 0.06)",
  // Unstyled icon buttons (code copy) on hover (measured 2026-09-05).
  iconButtonHoverSurface: "#eaeaea",
  codeText: "#c01343",
  codeBorder: "rgba(29, 28, 29, 0.13)",
  inlineCodeSurface: "rgba(29, 28, 29, 0.04)",
  controlBorder: "rgba(94, 93, 96, 0.45)",
  controlText: "#1d1c1d",
  // Only the dark default alert shows its hairline (measured 2026-09-05).
  alertDefaultBorder: "transparent",
  alertDefaultIcon: "#5e5d60",
  alertDefaultSurface: "#eaeaea",
  alertErrorIcon: "#c01343",
  alertErrorSurface: "#ffeff4",
  alertInfoSurface: "#e5f7fd",
  alertSuccessIcon: "#007a5a",
  alertSuccessSurface: "#d2f1e4",
  alertWarningIcon: "#6b5000",
  alertWarningSurface: "#fff5d1",
  // Broadcast mentions (@here/@channel/@everyone) reuse Slack's warning
  // palette: pale yellow highlight behind bold body-color text in light,
  // amber text on a dim amber well in dark (measured rich-inline golden).
  broadcastSurface: "#fff5d1",
  broadcastText: "#1d1c1d",
  mentionSurface: "rgba(54, 197, 240, 0.13)",
  mentionHoverSurface: "rgba(29, 155, 209, 0.2)",
  mentionHoverText: "#0b4c8c",
  selectionSurface: "#f1f2f3",
  // Multi-select option tokens (measured 2026-09-05).
  tokenSurface: "rgba(54, 197, 240, 0.13)",
  slugSurface: "rgba(29, 28, 29, 0.06)",
  slugText: "#1d1c1d",
  tagSurface: "rgba(29, 28, 29, 0.06)",
  shadow: "0 1px 3px rgb(0 0 0 / 0.08)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  largeFontSize: "18px",
  largeLineHeight: "24px",
  radiusSmall: "4px",
  radiusControl: "6px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  chartTickText: "#5e5d60",
  chartText: "#1d1c1d",
  chartTickFontFamily: "Lato, Slack-Lato, appleLogo, sans-serif",
  chartAreaFallbackOpacity: "0.12",
  chartSeries1: "#e96825",
  chartSeries2: "#20a271",
  chartSeries3: "#c474d3",
  chartSeries4: "#0e9dd3",
  chartSeries5: "#ef3e75",
  chartSeries6: "#4864d2",
  chartSeries7: "#c84600",
  chartSeries8: "#0e674d",
  chartSeries9: "#611f69",
  chartSeries10: "#0071a4",
  chartSeries11: "#9e0b2e",
  chartSeries12: "#2840a9",
  chartSeriesTint1: "#ffede5",
  chartSeriesTint2: "#e3fff3",
  chartSeriesTint3: "#f9edff",
  chartSeriesTint4: "#e3f8ff",
  chartSeriesTint5: "#ffe8ef",
  chartSeriesTint6: "#f0f3fc",
});

export const lightTheme: stylex.Theme<typeof tokens> = stylex.createTheme(tokens, {
  surface: "#ffffff",
  surfaceRaised: "#ffffff",
  surfaceSunken: "#f8f8f8",
  text: "#1d1c1d",
  textSecondary: "#454447",
  fadedText: "rgba(29, 28, 29, 0.7)",
  contextText: "#616061",
  link: "#1264a3",
  dialogCloseHoverSurface: "#eaeaea",
  keyboardKeyShadow: "rgba(94, 93, 96, 0.13) 0 -1px 0 0 inset",
  keyboardKeySurface: "#eaeaea",
  keyboardKeyText: "#1d1c1d",
  listActiveMultiSurface: "rgba(29, 28, 29, 0.06)",
  listActiveSurface: "#1264a3",
  listMutedText: "rgba(29, 28, 29, 0.7)",
  listOptionText: "#1d1c1d",
  listSelectedText: "#1264a3",
  listSurface: "#f8f8f8",
  menuItemText: "#1d1c1d",
  menuShadow: "0 4px 12px 0 rgba(0, 0, 0, 0.12)",
  menuSurface: "#ffffff",
  popoverRing: "rgba(29, 28, 29, 0.13)",
  planLine: "#eaeaea",
  linkHover: "#0b4c8c",
  border: "#dddddd",
  borderStrong: "#b7b7b7",
  cardBorder: "#eaeaea",
  outlineFaint: "rgba(94, 93, 96, 0.13)",
  // Inactive data_table page numbers (measured 2026-09-05).
  pageText: "rgba(29, 28, 29, 0.7)",
  // Slack's tertiary content tone: select placeholders and input hints
  // (measured 2026-09-05).
  textTertiary: "#5e5d60",
  tooltipSurface: "#1d1c1d",
  tooltipText: "#ffffff",
  quoteBar: "#dddddd",
  sunkenBand: "rgba(29, 28, 29, 0.06)",
  primary: "#007a5a",
  danger: "#e01e5a",
  // Builder buttons (measured 2026-09-05): outline hovers/presses onto the
  // sunken tone, primary/danger keep their fill and only gain the hover
  // shadow; dark filled buttons use lighter fills than the light palette.
  buttonHoverSurface: "#f8f8f8",
  buttonPrimarySurface: "#007a5a",
  buttonDangerSurface: "#e01e5a",
  controlHoverShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.098), 0 1px 2px -1px rgba(0, 0, 0, 0.098)",
  // Keyboard focus ring: 1px link ring plus a 5px 30% halo, border hidden.
  focusRing: "0 0 0 1px #1264a3, 0 0 0 5px rgba(18, 100, 163, 0.3)",
  imageEdge: "rgba(0, 0, 0, 0.1)",
  composerSurface: "#ffffff",
  composerBorder: "rgba(29, 28, 29, 0.13)",
  composerToolbarSurface: "#f8f8f8",
  highlight: "#1264a3",
  filterHighlight: "rgba(255, 198, 0, 0.18)",
  filterHighlightText: "#1d1c1d",
  posterBacking: "#000000",
  posterInk: "#ffffff",
  posterScrim: "rgba(29, 28, 29, 0.8)",
  posterShade: "linear-gradient(rgba(29, 28, 29, 0), rgba(29, 28, 29, 0.7) 70%)",
  warning: "#ecb22e",
  info: "#1d9bd1",
  success: "#2eb67d",
  // Markdown task checkboxes ring at 75% of the body ink (measured golden).
  checkboxBorder: "rgba(29, 28, 29, 0.75)",
  // Checked Block Kit checkbox fill and check glyph (measured 2026-09-05).
  checkboxCheck: "#ffffff",
  checkboxCheckedSurface: "#1264a3",
  // Checkbox keyboard focus: a 3px link ring plus a 2px 30% halo (buttons and
  // fields use the 1px + 5px ring instead).
  checkboxFocusRing: "0 0 0 3px #1264a3, 0 0 0 5px rgba(18, 100, 163, 0.3)",
  // Code-panel language label gray (measured #7c7a7f light, #797c81 dark).
  codeLabelText: "#7c7a7f",
  // Code-panel hairline (measured 2026-09-05).
  codePanelBorder: "rgba(29, 28, 29, 0.06)",
  // Unstyled icon buttons (code copy) on hover (measured 2026-09-05).
  iconButtonHoverSurface: "#eaeaea",
  codeText: "#c01343",
  codeBorder: "rgba(29, 28, 29, 0.13)",
  inlineCodeSurface: "rgba(29, 28, 29, 0.04)",
  controlBorder: "rgba(94, 93, 96, 0.45)",
  controlText: "#1d1c1d",
  // Only the dark default alert shows its hairline (measured 2026-09-05).
  alertDefaultBorder: "transparent",
  alertDefaultIcon: "#5e5d60",
  alertDefaultSurface: "#eaeaea",
  alertErrorIcon: "#c01343",
  alertErrorSurface: "#ffeff4",
  alertInfoSurface: "#e5f7fd",
  alertSuccessIcon: "#007a5a",
  alertSuccessSurface: "#d2f1e4",
  alertWarningIcon: "#6b5000",
  alertWarningSurface: "#fff5d1",
  // Broadcast mentions (@here/@channel/@everyone) reuse Slack's warning
  // palette: pale yellow highlight behind bold body-color text in light,
  // amber text on a dim amber well in dark (measured rich-inline golden).
  broadcastSurface: "#fff5d1",
  broadcastText: "#1d1c1d",
  mentionSurface: "rgba(54, 197, 240, 0.13)",
  mentionHoverSurface: "rgba(29, 155, 209, 0.2)",
  mentionHoverText: "#0b4c8c",
  selectionSurface: "#f1f2f3",
  // Multi-select option tokens (measured 2026-09-05).
  tokenSurface: "rgba(54, 197, 240, 0.13)",
  slugSurface: "rgba(29, 28, 29, 0.06)",
  slugText: "#1d1c1d",
  tagSurface: "rgba(29, 28, 29, 0.06)",
  shadow: "0 1px 3px rgb(0 0 0 / 0.08)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  largeFontSize: "18px",
  largeLineHeight: "24px",
  radiusSmall: "4px",
  radiusControl: "6px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  chartTickText: "#5e5d60",
  chartText: "#1d1c1d",
  chartTickFontFamily: "Lato, Slack-Lato, appleLogo, sans-serif",
  chartAreaFallbackOpacity: "0.12",
  chartSeries1: "#e96825",
  chartSeries2: "#20a271",
  chartSeries3: "#c474d3",
  chartSeries4: "#0e9dd3",
  chartSeries5: "#ef3e75",
  chartSeries6: "#4864d2",
  chartSeries7: "#c84600",
  chartSeries8: "#0e674d",
  chartSeries9: "#611f69",
  chartSeries10: "#0071a4",
  chartSeries11: "#9e0b2e",
  chartSeries12: "#2840a9",
  chartSeriesTint1: "#ffede5",
  chartSeriesTint2: "#e3fff3",
  chartSeriesTint3: "#f9edff",
  chartSeriesTint4: "#e3f8ff",
  chartSeriesTint5: "#ffe8ef",
  chartSeriesTint6: "#f0f3fc",
});

export const darkTheme: stylex.Theme<typeof tokens> = stylex.createTheme(tokens, {
  surface: "#1a1d21",
  surfaceRaised: "#1a1d21",
  surfaceSunken: "#212428",
  text: "#d1d2d3",
  textSecondary: "#b9babd",
  // Builder dark placeholders composite to rgb(154,156,158) over the canvas:
  // the dark text color at 70%, not white at 70%.
  // Measured 2026-09-05 (card subtext, pagination): Slack fades #e8e8e8, not
  // the body ink, in dark.
  fadedText: "rgba(232, 232, 232, 0.7)",
  contextText: "#ababad",
  link: "#2ba5ce",
  dialogCloseHoverSurface: "rgba(232, 232, 232, 0.13)",
  keyboardKeyShadow: "rgba(121, 124, 129, 0.3) 0 -1px 0 0 inset",
  keyboardKeySurface: "#212428",
  keyboardKeyText: "#f8f8f8",
  listActiveMultiSurface: "rgba(248, 248, 248, 0.06)",
  listActiveSurface: "#1264a3",
  listMutedText: "rgba(232, 232, 232, 0.7)",
  listOptionText: "#d1d2d3",
  listSelectedText: "#1d9bd1",
  listSurface: "#1a1d21",
  menuItemText: "#f8f8f8",
  menuShadow: "0 4px 12px 0 rgba(0, 0, 0, 0.12)",
  menuSurface: "#212428",
  popoverRing: "rgba(232, 232, 232, 0.13)",
  planLine: "#212428",
  linkHover: "#36c5f0",
  border: "#35373b",
  borderStrong: "#5b5e62",
  cardBorder: "#373a3e",
  outlineFaint: "rgba(121, 124, 129, 0.3)",
  pageText: "rgba(232, 232, 232, 0.7)",
  textTertiary: "#9a9b9e",
  tooltipSurface: "#212428",
  tooltipText: "#f8f8f8",
  quoteBar: "#b9babd",
  sunkenBand: "rgba(248, 248, 248, 0.06)",
  primary: "#007a5a",
  danger: "#e01e5a",
  buttonHoverSurface: "#1a1d21",
  buttonPrimarySurface: "#177e56",
  buttonDangerSurface: "#d3305d",
  controlHoverShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.098), 0 1px 2px -1px rgba(0, 0, 0, 0.098)",
  focusRing: "0 0 0 1px #2ba5ce, 0 0 0 5px rgba(43, 165, 206, 0.3)",
  imageEdge: "rgba(0, 0, 0, 0.1)",
  composerSurface: "#222529",
  composerBorder: "#565856",
  composerToolbarSurface: "#222529",
  highlight: "#1d9bd1",
  filterHighlight: "rgba(160, 115, 0, 0.18)",
  filterHighlightText: "#dea700",
  posterBacking: "#000000",
  posterInk: "#ffffff",
  posterScrim: "rgba(29, 28, 29, 0.8)",
  posterShade: "linear-gradient(rgba(29, 28, 29, 0), rgba(29, 28, 29, 0.7) 70%)",
  warning: "#ecb22e",
  info: "#36c5f0",
  success: "#2eb67d",
  checkboxBorder: "rgba(209, 210, 211, 0.75)",
  checkboxCheck: "#f8f8f8",
  checkboxCheckedSurface: "#0a77a7",
  checkboxFocusRing: "0 0 0 3px #2ba5ce, 0 0 0 5px rgba(43, 165, 206, 0.3)",
  codeLabelText: "#797c81",
  codePanelBorder: "rgba(248, 248, 248, 0.06)",
  iconButtonHoverSurface: "#212428",
  codeText: "#e8912d",
  codeBorder: "rgba(232, 232, 232, 0.13)",
  inlineCodeSurface: "rgba(232, 232, 232, 0.04)",
  controlBorder: "rgba(121, 124, 129, 0.5)",
  // Builder dark form controls brighten their labels and chevrons past the
  // body text color.
  controlText: "#f8f8f8",
  alertDefaultBorder: "rgba(121, 124, 129, 0.5)",
  alertDefaultIcon: "#9a9b9e",
  alertDefaultSurface: "#212428",
  alertErrorIcon: "#de678a",
  alertErrorSurface: "#411b29",
  alertInfoSurface: "#142f3e",
  alertSuccessIcon: "#3daa7c",
  alertSuccessSurface: "#17382f",
  alertWarningIcon: "#dea700",
  alertWarningSurface: "#322d1b",
  broadcastSurface: "#322d1b",
  broadcastText: "#dea700",
  mentionSurface: "rgba(3, 102, 150, 0.25)",
  mentionHoverSurface: "rgba(29, 155, 209, 0.2)",
  mentionHoverText: "#40b3e4",
  selectionSurface: "#35373b",
  tokenSurface: "rgba(3, 102, 150, 0.25)",
  slugSurface: "rgba(232, 232, 232, 0.06)",
  slugText: "#f8f8f8",
  tagSurface: "rgba(248, 248, 248, 0.06)",
  shadow: "0 1px 3px rgb(0 0 0 / 0.28)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  largeFontSize: "18px",
  largeLineHeight: "24px",
  radiusSmall: "4px",
  radiusControl: "6px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  chartTickText: "#9a9b9e",
  chartText: "#f8f8f8",
  chartTickFontFamily: "Lato, Slack-Lato, appleLogo, sans-serif",
  chartAreaFallbackOpacity: "0.24",
  chartSeries1: "#d56a37",
  chartSeries2: "#259b69",
  chartSeries3: "#b26ec3",
  chartSeries4: "#1699ca",
  chartSeries5: "#d94c75",
  chartSeries6: "#4d65c5",
  chartSeries7: "#e4a07f",
  chartSeries8: "#8dd2b5",
  chartSeries9: "#d8bae1",
  chartSeries10: "#58bdde",
  chartSeries11: "#e6a7ba",
  chartSeries12: "#899bdc",
  chartSeriesTint1: "#381000",
  chartSeriesTint2: "#05241b",
  chartSeriesTint3: "#200221",
  chartSeriesTint4: "#001a2d",
  chartSeriesTint5: "#300005",
  chartSeriesTint6: "#040b3d",
});
