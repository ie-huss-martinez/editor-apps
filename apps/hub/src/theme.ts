import { createTheme, type ThemePair } from "@hussmartinez/ui";

/**
 * The site's brand: ui's built-in themes with a teal accent. Contrast
 * follows ui's `checkContrast` targets (WCAG 2.2 AA).
 *
 * The build writes this as a static stylesheet (see `astro.config.ts`),
 * so the page needs no inline `<style>` and the CSP can stay `style-src 'self'`.
 */
export const brandTheme: ThemePair = {
  light: createTheme({
    extends: "light",
    tokens: {
      "color-accent": "#0f766e",
      "color-accent-hover": "#115e59",
      "color-accent-active": "#134e4a",
      "color-accent-subtle": "#ccfbf1",
      "color-accent-text": "#0f766e",
      "color-on-accent": "#ffffff",
      "focus-ring-color": "#0f766e",
    },
  }),
  dark: createTheme({
    extends: "dark",
    tokens: {
      "color-accent": "#5eead4",
      "color-accent-hover": "#99f6e4",
      "color-accent-active": "#2dd4bf",
      "color-accent-subtle": "#134e4a",
      "color-accent-text": "#5eead4",
      "color-on-accent": "#042f2e",
      "focus-ring-color": "#5eead4",
    },
  }),
};
