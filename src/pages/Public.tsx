import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/useMeta";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-white"><nav aria-label="Public" className="mx-auto flex max-w-3xl items-center justify-between p-4 text-sm"><Link to="/login" className="font-bold text-brand">Smart Retail</Link>
        <span className="flex gap-4"><Link to="/faq">FAQ</Link><Link to="/privacy">Privacy Policy</Link><Link to="/login">Log in</Link></span></nav></header>
      <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-8"><h1 className="text-2xl font-bold">{title}</h1>{children}</main>
      <footer className="border-t p-4 text-center text-xs text-slate-500"><Link to="/privacy">Privacy Policy</Link> · <Link to="/faq">FAQ</Link></footer>
    </div>);
}
const h = "mt-4 text-lg font-semibold";
export function Privacy() {
  usePageMeta("Privacy Policy", "How Smart Retail collects, uses, stores and protects shop and customer data.", true);
  return (
    <Shell title="Privacy Policy"><p className="text-sm text-slate-500">Last updated: [DATE]. Operated by [LEGAL BUSINESS NAME], [ADDRESS]. Contact: [PRIVACY EMAIL]. Fill in these placeholders and have the policy reviewed by a qualified professional before launch.</p>
      <h2 className={h}>Data we collect</h2><p>Account details (name, email), shop details (name, address, mobile, GSTIN), products, stock, invoices, and customer name, mobile and optional email entered by shop owners.</p>
      <h2 className={h}>How we use it</h2><p>To run billing, inventory, reports and notifications for your shop. We do not sell personal data.</p>
      <h2 className={h}>Storage and security</h2><p>Data is stored in a managed database with per-shop access controls. Payment credentials, UPI PINs, OTPs and banking passwords are never stored by this app.</p>
      <h2 className={h}>Third-party services</h2><p>Database and authentication hosting, and optionally analytics, a payment provider and the WhatsApp Business Platform when you enable them: [LIST PROVIDERS].</p>
      <h2 className={h}>Retention</h2><p>Data is kept while your account is active and for [PERIOD] afterwards, unless the law requires otherwise.</p>
      <h2 className={h}>Your choices and contact</h2><p>You can ask to access, correct or delete your data by contacting [PRIVACY EMAIL].</p></Shell>);
}
const FAQ: [string, string][] = [
  ["How do I create a bill?", "Open New Bill, scan or search products, set the customer and payment details, then confirm. Totals are calculated again on the server."],
  ["How is stock updated?", "Stock is deducted automatically when a bill is confirmed, and every change is recorded in the movement history. Stock can never go below zero."],
  ["How do I add products?", "Use the Products page. You can add a barcode, GST rate, unit, minimum stock level and an image."],
  ["Does the app accept UPI payments?", "UPI bills are saved as Pending. Automatic payment confirmation needs a payment provider account and is not connected yet."],
  ["Can I print or share invoices?", "Open an invoice and choose Print / Save as PDF. WhatsApp sending needs a WhatsApp Business provider and is not connected yet."],
  ["Is my data secure?", "Each shop can only access its own data, enforced in the database. Never share your password or keys."],
  ["What customer information is stored?", "Only name, mobile number and optional email, plus the invoices linked to them."]];
export function Faq() {
  usePageMeta("FAQ", "Answers about billing, stock, products, UPI payments, invoices, WhatsApp, security and customer data in Smart Retail.", true);
  return (<Shell title="Frequently asked questions">{FAQ.map(([q, a]) => <details key={q} className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-sm text-slate-600">{a}</p></details>)}</Shell>);
}
