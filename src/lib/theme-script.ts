/**
 * @file theme-script.ts
 * @description Puts the visitor's saved theme on <html> as the page opens. Apart from
 * lib/site-theme.ts because the layout runs on the server, which can't load React's browser hooks.
 */
import { themes } from "@/lib/themes";

/** Where localStorage keeps the theme, and whether its motion is paused */
export const THEME_KEY = "site-theme";
export const PAUSED_KEY = "site-theme-paused";

/** Runs in <head>, before the page is painted, so a saved theme shows at once without a flash */
export const themeScript = `try{var d=document.documentElement,t=localStorage.getItem("${THEME_KEY}");if(${JSON.stringify(themes.map((t) => t.id))}.includes(t))d.dataset.theme=t;if(localStorage.getItem("${PAUSED_KEY}"))d.dataset.themePaused=""}catch(e){}`;
