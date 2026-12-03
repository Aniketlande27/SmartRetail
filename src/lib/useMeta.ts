import { useEffect } from "react";
// Sets title + description per page. Only public pages are indexable, and only when VITE_ALLOW_INDEXING=true (production).
export function usePageMeta(title: string, description?: string, isPublic = false) {
  useEffect(() => {
    document.title = `${title} · Smart Retail`;
    const set = (name: string, content: string) => { let m = document.querySelector(`meta[name="${name}"]`); if (!m) { m = document.createElement("meta"); m.setAttribute("name", name); document.head.appendChild(m); } m.setAttribute("content", content); };
    if (description) set("description", description);
    set("robots", isPublic && import.meta.env.VITE_ALLOW_INDEXING === "true" ? "index,follow" : "noindex,nofollow");
  }, [title, description, isPublic]);
}
