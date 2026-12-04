import { useState } from "react";
import { THEMES, saveTheme } from "../lib/theme";
export default function ThemePicker() {
  const [cur, setCur] = useState(document.documentElement.dataset.theme ?? "blue");
  return (
    <div className="space-y-3 rounded-xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">Appearance</h2><p className="text-sm text-slate-600">Choose the accent colour. This is saved on this device.</p>
      <div className="flex flex-wrap gap-2">{THEMES.map(([k, l]) => <button key={k} data-theme={k} onClick={() => { saveTheme(k); setCur(k); }} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${cur === k ? "border-brand font-medium" : ""}`}><span className="h-4 w-4 rounded-full bg-brand" aria-hidden />{l}</button>)}</div></div>);
}
