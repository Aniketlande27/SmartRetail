export const THEMES = [["blue", "Classic blue"], ["indigo", "Indigo"], ["teal", "Teal"]] as const;
const KEY = "sr_theme";
export const applyTheme = (t?: string) => { const v = t ?? (() => { try { return localStorage.getItem(KEY) ?? "blue"; } catch { return "blue"; } })(); document.documentElement.dataset.theme = v; };
export const saveTheme = (t: string) => { try { localStorage.setItem(KEY, t); } catch { /* ignore */ } applyTheme(t); };
