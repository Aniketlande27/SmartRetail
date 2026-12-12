import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { LogOut, Bell, Menu, PanelLeftClose, PanelLeftOpen, Search, Store, X } from "lucide-react";
import { NAV } from "./nav";
import ShopSwitcher from "./ShopSwitcher";
import ChatWidget from "../assistant/ChatWidget";
import { useAuth } from "../auth/AuthContext";

export default function Layout() {
  const { shop, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const current = NAV.find((n) => n.to === pathname)?.label ?? (pathname === "/notifications" ? "Notifications" : pathname.startsWith("/invoice/") ? "Invoice" : pathname.startsWith("/products/") ? "Product details" : "Page not found");
  useEffect(() => { document.title = `${current} · Smart Retail`; }, [current]);

  const links = (compact: boolean) => NAV.map(({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} end title={label}
      className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        isActive ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}>
      <Icon size={18} aria-hidden /> {!compact && label}
    </NavLink>));

  return (
    <div className="flex min-h-screen">
      <aside className={`hidden md:flex flex-col border-r bg-white p-3 gap-1 transition-all ${collapsed ? "w-[68px]" : "w-60"}`}>
        <div className="flex items-center gap-2 px-2 py-3 font-bold text-brand"><Store size={22} aria-hidden />{!collapsed && "Smart Retail"}</div>
        <nav className="flex flex-col gap-1" aria-label="Main">{links(collapsed)}</nav>
        <button onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar"
          className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-500 hover:bg-slate-100">
          {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /> Collapse</>}
        </button>
      </aside>

      {open && <div className="fixed inset-0 z-40 bg-navy/40 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white p-3 shadow-xl transition-transform md:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-2 py-3 font-bold text-brand">
          <span className="flex items-center gap-2"><Store size={22} />Smart Retail</span>
          <button onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Mobile">{links(false)}</nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-white/90 px-4 py-3 backdrop-blur">
          <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
          <ShopSwitcher />
          <div className="relative mx-auto w-full max-w-md">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" aria-hidden />
            <input aria-label="Search" placeholder="Search products, bills, customers…" disabled
              className="w-full rounded-lg border bg-slate-50 py-2 pl-9 pr-3 text-sm" />
          </div>
          <Link to="/notifications" aria-label="Notifications" className="rounded-lg p-2 hover:bg-slate-100"><Bell size={18} /></Link>
          <div className="grid h-8 w-8 place-items-center rounded-full bg-brand text-xs font-semibold text-white" title="Account">{(shop?.name ?? "U").slice(0, 2).toUpperCase()}</div>
          <button onClick={signOut} aria-label="Log out" title="Log out" className="rounded-lg p-2 hover:bg-slate-100"><LogOut size={18} /></button>
        </header>
        <main className="p-4 md:p-6"><Outlet /></main>
        <ChatWidget />
      </div>
    </div>
  );
}
