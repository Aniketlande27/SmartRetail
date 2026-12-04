import { useEffect, useState } from "react";
// Re-renders every `ms` so pages can reload live data (new orders, payments, stock changes).
export function useTick(ms: number) { const [t, setT] = useState(0); useEffect(() => { const i = setInterval(() => setT((x) => x + 1), ms); return () => clearInterval(i); }, [ms]); return t; }
