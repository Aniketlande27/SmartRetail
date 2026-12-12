import { supabase } from "../lib/supabase";
import { normalizeDigits } from "../lib/invoiceParse";

export type Lang = "en" | "hi" | "mr";
export type Action = { label: string; to?: string; csv?: { name: string; content: string } };
export type Reply = { text: string; chart?: { labels: string[]; values: number[] }; actions?: Action[]; navigate?: string };
export type Ctx = { shopId: string; lang: Lang; history: { role: "user" | "assistant"; content: string }[]; page: string };
const AI = import.meta.env.VITE_AI_ASSISTANT_ENABLED === "true";
const rupee = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const dshort = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Only these pages can ever be opened by the assistant.
export const PAGES: { path: string; re: RegExp; n: Record<Lang, string> }[] = [
  { path: "/reports", re: /report|रिपोर्ट|अहवाल/, n: { en: "Reports", hi: "रिपोर्ट", mr: "अहवाल" } },
  { path: "/sales", re: /history|इतिहास/, n: { en: "Sales History", hi: "बिक्री इतिहास", mr: "विक्री इतिहास" } },
  { path: "/orders", re: /order|ऑर्डर/, n: { en: "Orders", hi: "ऑर्डर", mr: "ऑर्डर" } },
  { path: "/suppliers", re: /supplier|सप्लायर|पुरवठादार/, n: { en: "Suppliers", hi: "सप्लायर", mr: "पुरवठादार" } },
  { path: "/payments", re: /payment|भुगतान|पेमेंट|देयक/, n: { en: "Payments", hi: "भुगतान", mr: "पेमेंट" } },
  { path: "/customers", re: /customer|ग्राहक/, n: { en: "Customers", hi: "ग्राहक", mr: "ग्राहक" } },
  { path: "/billing", re: /new bill|billing|create (a )?bill|नया बिल|नवीन बिल|बिल बना/, n: { en: "New Bill", hi: "नया बिल", mr: "नवीन बिल" } },
  { path: "/inventory", re: /inventory|इन्वेंटरी|इन्व्हेंटरी|साठा|^\s*stock\s*$/, n: { en: "Inventory", hi: "इन्वेंटरी", mr: "साठा" } },
  { path: "/products", re: /product|सामान|उत्पाद|वस्तू|प्रोडक्ट/, n: { en: "Products", hi: "प्रोडक्ट", mr: "उत्पादने" } },
  { path: "/settings", re: /setting|सेटिंग/, n: { en: "Settings", hi: "सेटिंग", mr: "सेटिंग्ज" } },
  { path: "/dashboard", re: /dashboard|^\s*home\s*$|डैशबोर्ड|डॅशबोर्ड/, n: { en: "Dashboard", hi: "डैशबोर्ड", mr: "डॅशबोर्ड" } },
];
const NAV_VERB = /\b(open|go to|goto|take me|navigate|switch to|visit)\b|खोल|जाओ|जाइए|उघड|चला/;
const SOFT_VERB = /\b(check|show( me)?|see|view|look at)\b|दिखाओ|दिखाइए|देखो|दाखव|पहा/; // only opens a page when the sentence is not asking for analysis
const ANALYSIS = /analy|insight|trend|performance|summary|report|revenue|income|earning|turnover|\bsales?\b|how much|बिक्री|विक्री|कमाई|आमदनी|रिपोर्ट|अहवाल|विश्लेषण|उलाढाल/;

const S = {
  en: { greet: (n: string, s: string) => `Hello${n ? " " + n : ""}! I'm the assistant for ${s}. Ask for a sales analysis ("last 15 days"), stock status, or say "open orders".`,
    help: 'I can open pages ("open orders"), analyse sales ("last 15 days sales analysis"), and check stock, orders, unpaid bills and supplier approvals. I only read your data. I cannot approve, pay or delete anything.',
    open: (p: string) => `Opening ${p}.`, err: "I couldn't get that data right now. Please try again.",
    title: (d: number, a: string, b: string) => `Sales analysis, last ${d} day(s) (${a} to ${b})`, none: "No sales in this period.", sales: (r: string, b: number, a: string) => `Sales ${r} from ${b} bills. Average bill ${a}.`,
    up: (p: number, d: number, v: string) => `Up ${p}% compared with the previous ${d} day(s) (${v}).`, down: (p: number, d: number, v: string) => `Down ${p}% compared with the previous ${d} day(s) (${v}).`, nocmp: "No sales in the previous period to compare.",
    best: (d: string, r: string) => `Best day: ${d} (${r}).`, top: (l: string) => `Top products: ${l}.`, pay: (l: string) => `Payment methods: ${l}.`, gst: (g: string) => `GST collected: ${g}.`, unpaid: (u: string) => `Unpaid in this period: ${u}.`,
    ord: (n: number, g: number) => (n || g ? `${n} order(s) are waiting for your approval${g ? `, and ${g} in price talks or awaiting payment choice` : ""}.` : "No orders are waiting."),
    stock: (o: string, l: string) => `Out of stock: ${o || "none"}. Low stock: ${l || "none"}.`, stockOk: "All products are well stocked.", due: (n: number, a: string) => (n ? `${n} bill(s) are unpaid or part-paid, ${a} in total.` : "No unpaid bills."),
    sup: (n: number) => (n ? `${n} supplier invoice(s) need your approval.` : "No supplier invoices are waiting."), cust: (n: number) => `You have ${n} customers.`, today: (r: string, n: number) => `Today: ${r} from ${n} bills.`, csv: "Download CSV", rep: "Open Reports" },
  hi: { greet: (n: string, s: string) => `नमस्ते${n ? " " + n : ""}! मैं ${s} का सहायक हूँ। बिक्री विश्लेषण ("पिछले 15 दिन"), स्टॉक की स्थिति पूछिए, या कहिए "ऑर्डर खोलो"।`,
    help: 'मैं पेज खोल सकता हूँ ("ऑर्डर खोलो"), बिक्री का विश्लेषण कर सकता हूँ, और स्टॉक, ऑर्डर, बकाया बिल व सप्लायर मंज़ूरी बता सकता हूँ। मैं सिर्फ़ आपका डेटा पढ़ता हूँ, मंज़ूरी, भुगतान या डिलीट नहीं कर सकता।',
    open: (p: string) => `${p} खोल रहा हूँ।`, err: "अभी वह जानकारी नहीं मिल सकी। कृपया फिर कोशिश करें।",
    title: (d: number, a: string, b: string) => `पिछले ${d} दिन का बिक्री विश्लेषण (${a} से ${b})`, none: "इस अवधि में कोई बिक्री नहीं।", sales: (r: string, b: number, a: string) => `बिक्री ${r}, ${b} बिल। औसत बिल ${a}।`,
    up: (p: number, d: number, v: string) => `पिछले ${d} दिन से ${p}% ज़्यादा (${v})।`, down: (p: number, d: number, v: string) => `पिछले ${d} दिन से ${p}% कम (${v})।`, nocmp: "तुलना के लिए पिछली अवधि में बिक्री नहीं है।",
    best: (d: string, r: string) => `सबसे अच्छा दिन: ${d} (${r})।`, top: (l: string) => `सबसे ज़्यादा बिकने वाले: ${l}।`, pay: (l: string) => `भुगतान के तरीके: ${l}।`, gst: (g: string) => `वसूला गया GST: ${g}।`, unpaid: (u: string) => `इस अवधि में बकाया: ${u}।`,
    ord: (n: number, g: number) => (n || g ? `${n} ऑर्डर आपकी मंज़ूरी का इंतज़ार कर रहे हैं${g ? `, और ${g} भाव-ताव या भुगतान चुनने के इंतज़ार में हैं` : ""}।` : "कोई ऑर्डर इंतज़ार में नहीं है।"),
    stock: (o: string, l: string) => `स्टॉक खत्म: ${o || "कोई नहीं"}। कम स्टॉक: ${l || "कोई नहीं"}।`, stockOk: "सभी सामान का स्टॉक ठीक है।", due: (n: number, a: string) => (n ? `${n} बिल बकाया हैं, कुल ${a}।` : "कोई बकाया बिल नहीं।"),
    sup: (n: number) => (n ? `${n} सप्लायर बिलों को आपकी मंज़ूरी चाहिए।` : "कोई सप्लायर बिल इंतज़ार में नहीं है।"), cust: (n: number) => `आपके ${n} ग्राहक हैं।`, today: (r: string, n: number) => `आज: ${n} बिलों से ${r}।`, csv: "CSV डाउनलोड करें", rep: "रिपोर्ट खोलें" },
  mr: { greet: (n: string, s: string) => `नमस्कार${n ? " " + n : ""}! मी ${s} चा सहाय्यक आहे. विक्री विश्लेषण ("गेले 15 दिवस"), साठ्याची स्थिती विचारा किंवा म्हणा "ऑर्डर उघडा".`,
    help: 'मी पेज उघडू शकतो ("ऑर्डर उघडा"), विक्रीचे विश्लेषण करू शकतो आणि साठा, ऑर्डर, थकीत बिले व पुरवठादार मंजुरी सांगू शकतो. मी फक्त तुमचा डेटा वाचतो, मंजुरी, पेमेंट किंवा डिलीट करू शकत नाही.',
    open: (p: string) => `${p} उघडत आहे.`, err: "ती माहिती आत्ता मिळू शकली नाही. कृपया पुन्हा प्रयत्न करा.",
    title: (d: number, a: string, b: string) => `गेल्या ${d} दिवसांचे विक्री विश्लेषण (${a} ते ${b})`, none: "या कालावधीत विक्री नाही.", sales: (r: string, b: number, a: string) => `विक्री ${r}, ${b} बिले. सरासरी बिल ${a}.`,
    up: (p: number, d: number, v: string) => `मागील ${d} दिवसांपेक्षा ${p}% जास्त (${v}).`, down: (p: number, d: number, v: string) => `मागील ${d} दिवसांपेक्षा ${p}% कमी (${v}).`, nocmp: "तुलनेसाठी मागील कालावधीत विक्री नाही.",
    best: (d: string, r: string) => `सर्वोत्तम दिवस: ${d} (${r}).`, top: (l: string) => `सर्वाधिक विकले गेलेले: ${l}.`, pay: (l: string) => `पेमेंट पद्धती: ${l}.`, gst: (g: string) => `जमा केलेला GST: ${g}.`, unpaid: (u: string) => `या कालावधीत थकबाकी: ${u}.`,
    ord: (n: number, g: number) => (n || g ? `${n} ऑर्डर तुमच्या मंजुरीची वाट पाहत आहेत${g ? `, आणि ${g} भावाच्या चर्चेत किंवा पेमेंट निवडीच्या प्रतीक्षेत आहेत` : ""}.` : "कोणतीही ऑर्डर वाट पाहत नाही."),
    stock: (o: string, l: string) => `साठा संपला: ${o || "काहीही नाही"}. कमी साठा: ${l || "काहीही नाही"}.`, stockOk: "सर्व वस्तूंचा साठा ठीक आहे.", due: (n: number, a: string) => (n ? `${n} बिले थकीत आहेत, एकूण ${a}.` : "कोणतेही थकीत बिल नाही."),
    sup: (n: number) => (n ? `${n} पुरवठादार बिलांना तुमची मंजुरी हवी आहे.` : "कोणतेही पुरवठादार बिल वाट पाहत नाही."), cust: (n: number) => `तुमचे ${n} ग्राहक आहेत.`, today: (r: string, n: number) => `आज: ${n} बिलांमधून ${r}.`, csv: "CSV डाउनलोड करा", rep: "अहवाल उघडा" },
} as const;
export const greeting = (lang: Lang, name: string, shop: string) => S[lang].greet(name, shop);

type Snap = { today_revenue: number; today_bills: number; orders_waiting: number; orders_negotiating: number; out_of_stock: string[]; low_stock: string[]; unpaid_bills: number; unpaid_amount: number; customers: number; supplier_waiting: number };
type Ana = { days: number; from: string; to: string; revenue: number; prev_revenue: number; bills: number; gst: number; unpaid: number; daily: { date: string; revenue: number; bills: number }[]; top_products: { name: string; qty: number; revenue: number }[]; by_method: { method: string; revenue: number }[] };

// Short note shown when a page is opened (or auto-opened). Returns null when there is nothing worth saying.
export function brief(path: string, s: Snap, lang: Lang): string | null {
  const t = S[lang];
  if (path === "/orders") return t.ord(s.orders_waiting, s.orders_negotiating);
  if (path === "/inventory") return s.out_of_stock.length + s.low_stock.length ? t.stock(s.out_of_stock.join(", "), s.low_stock.join(", ")) : null;
  if (path === "/payments") return s.unpaid_bills ? t.due(s.unpaid_bills, rupee(s.unpaid_amount)) : null;
  if (path === "/suppliers") return s.supplier_waiting ? t.sup(s.supplier_waiting) : null;
  if (path === "/dashboard") return t.today(rupee(s.today_revenue), s.today_bills);
  return null;
}
const period = (k: string) => { const n = k.match(/(\d{1,3})\s*(?:day|days|din|दिन|दिवस)/); if (n) return Math.min(90, Math.max(1, +n[1])); if (/today|आज/.test(k)) return 1; if (/week|हफ्त|सप्ताह|आठवड/.test(k)) return 7; if (/fortnight/.test(k)) return 15; if (/month|महीन|महिन/.test(k)) return 30; if (/quarter/.test(k)) return 90; return 7; };

async function analysis(ctx: Ctx, days: number): Promise<Reply> {
  const t = S[ctx.lang]; const { data, error } = await supabase.rpc("sales_analysis", { p_shop: ctx.shopId, p_days: days }); if (error || !data) throw new Error("analysis");
  const a = data as Ana; const lines = [t.title(a.days, dshort(a.from), dshort(a.to))];
  const csv = { name: `sales-last-${a.days}-days.csv`, content: "Date,Revenue,Bills\r\n" + a.daily.map((d) => `${d.date},${d.revenue},${d.bills}`).join("\r\n") };
  const actions: Action[] = [{ label: t.csv, csv }, { label: t.rep, to: "/reports" }];
  if (!a.bills) return { text: `${lines[0]}\n${t.none}`, actions: [{ label: t.rep, to: "/reports" }] };
  lines.push(t.sales(rupee(a.revenue), a.bills, rupee(a.revenue / a.bills)));
  if (a.prev_revenue > 0) { const p = Math.round(((a.revenue - a.prev_revenue) / a.prev_revenue) * 100); lines.push(p >= 0 ? t.up(p, a.days, rupee(a.prev_revenue)) : t.down(Math.abs(p), a.days, rupee(a.prev_revenue))); } else lines.push(t.nocmp);
  const best = [...a.daily].sort((x, y) => y.revenue - x.revenue)[0]; if (best && best.revenue > 0) lines.push(t.best(dshort(best.date), rupee(best.revenue)));
  if (a.top_products.length) lines.push(t.top(a.top_products.slice(0, 3).map((p) => `${p.name} (${Number(p.qty)})`).join(", ")));
  if (a.by_method.length) lines.push(t.pay(a.by_method.map((m) => `${m.method} ${rupee(m.revenue)}`).join(", ")));
  lines.push(t.gst(rupee(a.gst))); if (a.unpaid > 0) lines.push(t.unpaid(rupee(a.unpaid)));
  return { text: lines.join("\n"), chart: { labels: a.daily.map((d) => dshort(d.date)), values: a.daily.map((d) => d.revenue) }, actions };
}
async function snapshot(ctx: Ctx): Promise<Snap> { const { data, error } = await supabase.rpc("shop_snapshot", { p_shop: ctx.shopId }); if (error || !data) throw new Error("snapshot"); return data as Snap; }
const pageFor = (k: string) => PAGES.find((p) => p.re.test(k));

export async function respond(input: string, ctx: Ctx): Promise<Reply> {
  const t = S[ctx.lang]; const k = normalizeDigits(input).toLowerCase().trim().slice(0, 300); const words = k.split(/\s+/).filter(Boolean).length;
  try {
    const pg = pageFor(k);
    if (pg && (NAV_VERB.test(k) || (SOFT_VERB.test(k) && (!ANALYSIS.test(k) || /page|पेज/.test(k))) || (/history|इतिहास/.test(k) && pg.path === "/sales"))) return await goto(pg.path, ctx);
    if (/^(hi|hello|hey|namaste|नमस्ते|नमस्कार)\b/.test(k) || /help|what can you|मदद|सहायता|मदत/.test(k)) return { text: t.help };
    if (ANALYSIS.test(k)) return await analysis(ctx, period(k));
    if (/(order|ऑर्डर).*(wait|pending|new|approv|इंतज़ार|प्रतीक्षा|वाट|नए|नवीन)|(wait|pending|new|how many).*(order|ऑर्डर)/.test(k)) { const s = await snapshot(ctx); return { text: t.ord(s.orders_waiting, s.orders_negotiating), actions: [{ label: S[ctx.lang].open(PAGES[2].n[ctx.lang]).replace(/[.।]$/, ""), to: "/orders" }] }; }
    if (/low stock|out of stock|reorder|restock|running low|stock status|स्टॉक.*(कम|खत्म)|कम स्टॉक|साठा.*(कमी|संपला)|कमी साठा/.test(k)) { const s = await snapshot(ctx); return { text: s.out_of_stock.length + s.low_stock.length ? t.stock(s.out_of_stock.join(", "), s.low_stock.join(", ")) : t.stockOk, actions: [{ label: PAGES[7].n[ctx.lang], to: "/inventory" }] }; }
    if (/unpaid|due\b|owe|credit|बकाया|उधार|थकबाकी|थकीत/.test(k)) { const s = await snapshot(ctx); return { text: t.due(s.unpaid_bills, rupee(s.unpaid_amount)), actions: [{ label: PAGES[4].n[ctx.lang], to: "/payments" }] }; }
    if (/supplier.*(approv|wait|pending|invoice)|approv.*supplier|सप्लायर.*(मंज़ूर|बिल)|पुरवठादार.*(मंजुरी|बिल)/.test(k)) { const s = await snapshot(ctx); return { text: t.sup(s.supplier_waiting), actions: [{ label: PAGES[3].n[ctx.lang], to: "/suppliers" }] }; }
    if (/(how many|कितने|किती).*(customer|ग्राहक)/.test(k)) { const s = await snapshot(ctx); return { text: t.cust(s.customers) }; }
    if (pg && words <= 3) return await goto(pg.path, ctx);
    if (AI) {
      const { data, error } = await supabase.functions.invoke("shop-assistant", { body: { shop_id: ctx.shopId, messages: [...ctx.history.slice(-8), { role: "user", content: input.slice(0, 600) }], lang: ctx.lang, page: ctx.page } });
      if (!error && data?.text) return { text: String(data.text), navigate: PAGES.some((p) => p.path === data.navigate) ? data.navigate : undefined };
    }
    return { text: t.help };
  } catch { return { text: t.err }; }
}
async function goto(path: string, ctx: Ctx): Promise<Reply> {
  const p = PAGES.find((x) => x.path === path)!; const lines = [S[ctx.lang].open(p.n[ctx.lang])];
  try { const b = brief(path, await snapshot(ctx), ctx.lang); if (b) lines.push(b); } catch { /* the page still opens */ }
  return { text: lines.join("\n"), navigate: path };
}
