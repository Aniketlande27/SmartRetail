// DEMO DATA ONLY. Replaced by Supabase queries from Phase 2 onward.
export const DEMO_SHOP = { name: "Demo Kirana Store" };
export type Product = { name: string; unit: string; price: number; stock: number; min: number };
export const PRODUCTS: Product[] = [
  { name: "Rice", unit: "kg", price: 60, stock: 120, min: 30 },
  { name: "Sugar", unit: "kg", price: 45, stock: 18, min: 25 },
  { name: "Cooking Oil", unit: "litre", price: 150, stock: 40, min: 15 },
  { name: "Milk", unit: "500ml", price: 30, stock: 0, min: 20 },
  { name: "Tea", unit: "250g", price: 120, stock: 9, min: 12 },
  { name: "Biscuits", unit: "pack", price: 10, stock: 200, min: 50 },
  { name: "Soap", unit: "piece", price: 35, stock: 64, min: 20 },
  { name: "Detergent", unit: "pack", price: 110, stock: 0, min: 10 },
];
export const WEEKLY = [
  { d: "Mon", v: 8200 }, { d: "Tue", v: 6400 }, { d: "Wed", v: 9100 }, { d: "Thu", v: 7300 },
  { d: "Fri", v: 10400 }, { d: "Sat", v: 13800 }, { d: "Sun", v: 11200 },
];
export const RECENT = [
  { inv: "INV-0042", customer: "Demo Customer A", amt: 640, status: "Paid" },
  { inv: "INV-0041", customer: "Demo Customer B", amt: 1210, status: "Pending" },
  { inv: "INV-0040", customer: "Walk-in", amt: 235, status: "Paid" },
  { inv: "INV-0039", customer: "Demo Customer C", amt: 880, status: "Failed" },
];
export const TOP = [["Rice", 86], ["Biscuits", 140], ["Cooking Oil", 31], ["Soap", 44]] as const;
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");
export const stockState = (p: Product) => (p.stock === 0 ? "out" : p.stock <= p.min ? "low" : "ok");
