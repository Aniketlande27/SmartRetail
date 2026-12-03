import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { isConfigured } from "../lib/supabase";
import SetupNotice from "../pages/auth/SetupNotice";

// Frontend guard for UX only. Real access control is Postgres RLS (supabase/migrations/002_rls.sql).
export default function RequireAuth({ needShop = true }: { needShop?: boolean }) {
  const { session, shop, shopError, loading, refreshShop, signOut } = useAuth();
  if (!isConfigured) return <SetupNotice />;
  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (needShop && !shop && shopError) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
          <h1 className="text-lg font-bold">Could not load your shop</h1>
          <p className="mt-2 text-sm text-red-700">{shopError}</p>
          <p className="mt-2 text-xs text-slate-600">If this mentions permissions or a missing function, run supabase/migrations/005_multi_shop.sql in the Supabase SQL Editor.</p>
          <div className="mt-4 flex gap-3">
            <button onClick={() => refreshShop()} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Try again</button>
            <button onClick={signOut} className="rounded-lg border bg-white px-4 py-2 text-sm font-medium">Log out</button>
          </div>
        </div>
      </div>);
  }
  if (needShop && !shop) return <Navigate to="/register-shop" replace />;
  return <Outlet />;
}
