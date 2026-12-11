import { LayoutDashboard, Package, Boxes, ReceiptText, History, Users, Wallet, ClipboardCheck, Truck, BarChart3, Settings } from "lucide-react";
export const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, phase: 1 },
  { to: "/products", label: "Products", icon: Package, phase: 3 },
  { to: "/inventory", label: "Inventory", icon: Boxes, phase: 4 },
  { to: "/billing", label: "New Bill", icon: ReceiptText, phase: 5 },
  { to: "/orders", label: "Orders", icon: ClipboardCheck, phase: 1 },
  { to: "/sales", label: "Sales History", icon: History, phase: 6 },
  { to: "/customers", label: "Customers", icon: Users, phase: 6 },
  { to: "/payments", label: "Payments", icon: Wallet, phase: 7 },
  { to: "/suppliers", label: "Suppliers", icon: Truck, phase: 1 },
  { to: "/reports", label: "Reports", icon: BarChart3, phase: 9 },
  { to: "/settings", label: "Settings", icon: Settings, phase: 9 },
];
