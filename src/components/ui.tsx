"use client";
// tekivex-ui is LearnHub's component library. Its bundle has no "use client" directive, so server
// components import it through this file.
import { createTheme, quantumDark, ThemeProvider } from "tekivex-ui";

export { TkxBadge, TkxButton, TkxCard } from "tekivex-ui";

const theme = createTheme(quantumDark, {
  bg: "#05070d",
  surface: "#0b1020",
  surfaceAlt: "#131a2e",
  border: "#2a3350",
  text: "#eef1ff",
  textMuted: "#aeb6d3",
  primary: "#22d3ee",
  secondary: "#a78bfa",
  danger: "#fb7185",
  warning: "#fbbf24",
  success: "#34d399",
  info: "#67e8f9",
});

export function UiProvider({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
