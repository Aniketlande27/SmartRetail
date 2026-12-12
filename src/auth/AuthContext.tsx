import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "../lib/supabase";

export type Shop = { id: string; name: string; role: string };
type Ctx = {
  session: Session | null; shop: Shop | null; shops: Shop[]; shopError: string; loading: boolean;
  refreshShop: () => Promise<void>; selectShop: (id: string) => void; signOut: () => Promise<void>;
};
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

const KEY = "sr_current_shop";
const stored = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [currentId, setCurrentId] = useState(stored());
  const [shopError, setShopError] = useState("");
  const [loading, setLoading] = useState(isConfigured);

  const loadShops = useCallback(async (s: Session | null) => {
    setShopError("");
    if (!s) return setShops([]);
    const { data, error } = await supabase.rpc("my_shops");
    if (error) { console.error("my_shops:", error); setShopError(error.message); return setShops([]); }
    setShops((data ?? []) as Shop[]);
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await loadShops(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setTimeout(() => loadShops(s), 0); });
    return () => sub.subscription.unsubscribe();
  }, [loadShops]);

  const shop = useMemo(() => shops.find((s) => s.id === currentId) ?? shops[0] ?? null, [shops, currentId]);
  const selectShop = (id: string) => { setCurrentId(id); try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ } };

  return (
    <AuthCtx.Provider value={{ session, shop, shops, shopError, loading, refreshShop: () => loadShops(session), selectShop,
      signOut: async () => { try { [localStorage, sessionStorage].forEach((st) => Object.keys(st).filter((k) => k.startsWith("sr_assistant_")).forEach((k) => st.removeItem(k))); } catch { /* ignore */ } await supabase.auth.signOut(); } }}>
      {children}
    </AuthCtx.Provider>);
}
