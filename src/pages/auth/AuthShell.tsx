import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Store } from "lucide-react";
import { isConfigured } from "../../lib/supabase";
import SetupNotice from "./SetupNotice";

export const inputCls = "mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand/40";
export const btnCls = "w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60";

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (<label className="block text-sm font-medium">{label}{children}{error && <span role="alert" className="mt-1 block text-xs text-red-600">{error}</span>}</label>);
}

export default function AuthShell({ title, title2, children }: { title: string; title2?: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · Smart Retail`; }, [title]);
  if (!isConfigured) return <SetupNotice />;
  return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex items-center gap-2 font-bold text-brand"><Store size={22} aria-hidden />Smart Retail</div>
        <h1 className="text-xl font-bold">{title2 ?? title}</h1>
        <div className="mt-5 space-y-4">{children}</div>
        <div className="mt-6 flex gap-4 text-xs text-slate-500"><Link to="/privacy">Privacy Policy</Link><Link to="/faq">FAQ</Link></div>
      </div>
    </div>);
}
