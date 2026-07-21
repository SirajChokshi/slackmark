import * as stylex from "@stylexjs/stylex";

type TokenName =
  | "border"
  | "borderStrong"
  | "codeSurface"
  | "codeText"
  | "codeBorder"
  | "controlBorder"
  | "contextText"
  | "danger"
  | "dangerHover"
  | "focus"
  | "fontFamily"
  | "fontSize"
  | "info"
  | "inlineCodeSurface"
  | "lineHeight"
  | "link"
  | "linkHover"
  | "mentionSurface"
  | "monoFamily"
  | "primary"
  | "primaryHover"
  | "radiusLarge"
  | "radiusMedium"
  | "radiusSmall"
  | "selectionSurface"
  | "shadow"
  | "smallFontSize"
  | "smallLineHeight"
  | "space1"
  | "space2"
  | "space3"
  | "space4"
  | "space5"
  | "space6"
  | "success"
  | "surface"
  | "surfaceRaised"
  | "surfaceSunken"
  | "text"
  | "textFaint"
  | "textSecondary"
  | "warning";

type TokenValues = Readonly<Record<TokenName, string>>;

export const tokens: stylex.VarGroup<TokenValues> = stylex.defineVars({
  surface: "#ffffff",
  surfaceRaised: "#ffffff",
  surfaceSunken: "#f8f8f8",
  text: "#1d1c1d",
  textSecondary: "#616061",
  textFaint: "#868686",
  contextText: "#616061",
  link: "#1264a3",
  linkHover: "#0b4c8c",
  border: "#dddddd",
  borderStrong: "#b7b7b7",
  focus: "#1d9bd1",
  primary: "#007a5a",
  primaryHover: "#148567",
  danger: "#e01e5a",
  dangerHover: "#c7194f",
  warning: "#ecb22e",
  info: "#1d9bd1",
  success: "#2eb67d",
  codeSurface: "#f8f8f8",
  codeText: "#c01343",
  codeBorder: "rgba(29, 28, 29, 0.13)",
  inlineCodeSurface: "rgba(29, 28, 29, 0.04)",
  controlBorder: "rgba(94, 93, 96, 0.45)",
  mentionSurface: "#e8f5fa",
  selectionSurface: "#f1f2f3",
  shadow: "0 1px 3px rgb(0 0 0 / 0.08)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  radiusSmall: "4px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  space6: "24px",
});

export const lightTheme: stylex.Theme<typeof tokens> = stylex.createTheme(tokens, {
  surface: "#ffffff",
  surfaceRaised: "#ffffff",
  surfaceSunken: "#f8f8f8",
  text: "#1d1c1d",
  textSecondary: "#454447",
  textFaint: "#5e5d60",
  contextText: "#616061",
  link: "#1264a3",
  linkHover: "#0b4c8c",
  border: "#dddddd",
  borderStrong: "#b7b7b7",
  focus: "#1d9bd1",
  primary: "#007a5a",
  primaryHover: "#148567",
  danger: "#e01e5a",
  dangerHover: "#c7194f",
  warning: "#ecb22e",
  info: "#1d9bd1",
  success: "#2eb67d",
  codeSurface: "#f8f8f8",
  codeText: "#c01343",
  codeBorder: "rgba(29, 28, 29, 0.13)",
  inlineCodeSurface: "rgba(29, 28, 29, 0.04)",
  controlBorder: "rgba(94, 93, 96, 0.45)",
  mentionSurface: "#e8f5fa",
  selectionSurface: "#f1f2f3",
  shadow: "0 1px 3px rgb(0 0 0 / 0.08)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  radiusSmall: "4px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  space6: "24px",
});

export const darkTheme: stylex.Theme<typeof tokens> = stylex.createTheme(tokens, {
  surface: "#1a1d21",
  surfaceRaised: "#1a1d21",
  surfaceSunken: "#212428",
  text: "#d1d2d3",
  textSecondary: "#b9babd",
  textFaint: "#8d8e90",
  contextText: "#ababad",
  link: "#2ba5ce",
  linkHover: "#36c5f0",
  border: "#35373b",
  borderStrong: "#5b5e62",
  focus: "#1d9bd1",
  primary: "#2eb67d",
  primaryHover: "#3ecb8d",
  danger: "#e01e5a",
  dangerHover: "#f0436d",
  warning: "#ecb22e",
  info: "#36c5f0",
  success: "#2eb67d",
  codeSurface: "#232529",
  codeText: "#ffa3c2",
  codeBorder: "rgba(248, 248, 248, 0.13)",
  inlineCodeSurface: "rgba(248, 248, 248, 0.08)",
  controlBorder: "rgba(121, 124, 129, 0.5)",
  mentionSurface: "#1b3947",
  selectionSurface: "#35373b",
  shadow: "0 1px 3px rgb(0 0 0 / 0.28)",
  fontFamily: "Slack-Lato, Slack-Fractions, appleLogo, sans-serif",
  monoFamily: "Slack-Roboto-Mono, Monaco, Menlo, Consolas, Courier New, monospace",
  fontSize: "15px",
  lineHeight: "22px",
  smallFontSize: "13px",
  smallLineHeight: "18px",
  radiusSmall: "4px",
  radiusMedium: "8px",
  radiusLarge: "12px",
  space1: "4px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space5: "20px",
  space6: "24px",
});
