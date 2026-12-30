/** The colours, in light and dark. Each meaning has one colour everywhere, and parts.ts gives each one its own form too. */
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
    page: "#14161a",
    room: "#1f2329",
    ink: "#f1efe9",
    soft: "#a9b3b1",
    number: "#ffb067",
    parts: { waiting: "#7f8c8a", active: "#ff8a4c", seen: "#c9963f", result: "#86a8ff", rejected: "#7f8c8a" },
  },
};
