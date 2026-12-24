/**
 * The themes visitors can pick beside the light/dark button (components/ThemeControls.tsx). None is
 * on until a visitor picks one, and every theme works in light and dark mode.
 *
 * A theme needs: a line here, its colors in app/themes.css (light and dark) and a moving scene in
 * lib/theme-scenes.ts. The type check finds a missing scene, and npm test checks the colors.
 */
export const themes = [
  { id: "christmas", label: "Christmas" },
  { id: "halloween", label: "Halloween" },
  { id: "lunar-new-year", label: "Lunar New Year" },
  { id: "canada-day", label: "Canada Day" },
  { id: "toronto-winter", label: "Toronto Winter" },
  { id: "cherry-blossom", label: "Cherry Blossom" },
  { id: "blueprint", label: "Blueprint" },
  { id: "space", label: "Space" },
] as const;

export type ThemeId = (typeof themes)[number]["id"];

export function isTheme(id: string | null | undefined): id is ThemeId {
  return themes.some((theme) => theme.id === id);
}
