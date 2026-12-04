import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

const GA = import.meta.env.VITE_GA_ID as string | undefined; const KEY = "sr_consent";
const scrub = (p: string) => p.replace(/^\/(o|s|invoice|join|products)\/[^/]+/, "/$1/:id"); // never send tokens or ids
declare global { interface Window { dataLayer: unknown[]; gtag: (...a: unknown[]) => void } }
export default function Consent() {
  const [c, setC] = useState(() => { try { return localStorage.getItem(KEY); } catch { return null; } }); const { pathname } = useLocation();
  useEffect(() => {
    if (!GA || c !== "yes") return;
    if (!window.gtag) {
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      const s = document.createElement("script"); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA)}`; document.head.appendChild(s);
      window.gtag("js", new Date()); window.gtag("config", GA, { send_page_view: false });
    }
    window.gtag("event", "page_view", { page_path: scrub(pathname), page_title: document.title });
  }, [c, pathname]);
  if (!GA || c) return null;
  const set = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } setC(v); };
  return (
    <div role="dialog" aria-label="Cookie consent" className="no-print fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-xl border bg-white p-4 text-sm shadow-lg">
      <p className="flex-1">We use anonymous analytics to improve the app. No customer names, phone numbers or payment details are sent.</p>
      <button onClick={() => set("no")} className="rounded-lg border px-3 py-2">Decline</button><button onClick={() => set("yes")} className="rounded-lg bg-brand px-3 py-2 text-white">Accept</button></div>);
}
