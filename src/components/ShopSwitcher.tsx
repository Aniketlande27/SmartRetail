import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Plus, Store } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

export default function ShopSwitcher() {
  const { shop, shops, selectShop } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        className="flex max-w-[170px] items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-slate-100">
        <Store size={16} aria-hidden /><span className="truncate">{shop?.name}</span><ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border bg-white p-1 shadow-lg">
          {shops.map((s) => (
            <button key={s.id} role="menuitem" onClick={() => { selectShop(s.id); setOpen(false); }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100">
              <span className="truncate">{s.name}</span>{s.id === shop?.id && <Check size={14} className="text-brand" />}
            </button>))}
          <Link to="/register-shop?new=1" onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-lg border-t px-3 py-2 text-sm font-medium text-brand hover:bg-slate-100"><Plus size={14} />Add another shop</Link>
        </div>)}
    </div>);
}
