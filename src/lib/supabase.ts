import { createClient } from "@supabase/supabase-js";
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
export const isConfigured = Boolean(url && key && !url.includes("YOUR-PROJECT"));
// Use only the origin so a stray path in the .env value cannot break requests.
const base = isConfigured ? new URL(url!).origin : "http://localhost";
export const supabase = createClient(base, isConfigured ? key! : "unconfigured");
