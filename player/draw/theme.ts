/**
 * The colours. Each meaning has one colour everywhere, and parts.ts gives each one its own form too.
 * The app is always dark, in its look "Night" (docs/design.md). "light" is only for pictures outside the app.
 */
import type { Meaning } from "../layout/shapes.ts";

export type ThemeName = "light" | "dark";

export interface Theme {
  /** Behind everything, as in the app. */
  page: string;
  /** Behind the parts of one approach. */
  room: string;
  ink: string;
  soft: string;
  /** The one number of an approach. */
  number: string;
  parts: Record<Meaning, string>;
}

export const THEMES: Record<ThemeName, Theme> = {
  light: {
    page: "#fbfaf7",
    room: "#f0f2f1",
    ink: "#1b1d22",
    soft: "#53605e",
    number: "#a34a00",
    parts: { waiting: "#7b8886", active: "#c2410c", seen: "#b7770d", result: "#1546d8", rejected: "#7b8886" },
  },
  dark: {
    page: "#0b0d0e",
    room: "#0b0d0e",
    ink: "#f3f5f1",
    soft: "#98a19d",
    number: "#f3f5f1",
    parts: { waiting: "#69746f", active: "#ff8f52", seen: "#c79a45", result: "#9db8ff", rejected: "#69746f" },
  },
};
