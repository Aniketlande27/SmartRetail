// Reads the key fields out of invoice text in English, Hindi or Marathi (Devanagari digits supported).
// It only suggests values for the form: the safety rules still decide what gets paid.
export type Parsed = { invoice_number: string | null; amount: number | null; invoice_date: string | null; po_number: string | null; bank_account: string | null; ifsc: string | null };
export const normalizeDigits = (s: string) => s.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));

export function parseInvoiceText(raw: string): Parsed {
  const t = normalizeDigits(raw).replace(/[ \t]+/g, " ");
  const first = (re: RegExp) => { const m = t.match(re); return m ? m[1].trim() : null; };
  const invoice_number = first(/(?:invoice|inv\.?|bill|बिल|इनवॉइस|इन्व्हॉइस|चलन)\s*(?:no\.?|number|num|क्र\.?|क्रमांक|संख्या|#)?\s*[:#-]?\s*([A-Z0-9\-/]*\d[A-Z0-9\-/]*)/i);
  let amount: number | null = null;
  for (const m of t.matchAll(/(?:grand\s*total|total\s*amount|amount\s*payable|net\s*payable|net\s*amount|total|कुल|एकूण|रक्कम|देय)[^\d\n]{0,25}([\d,]+(?:\.\d{1,2})?)/gi)) { const n = Number(m[1].replace(/,/g, "")); if (n > 0) amount = n; }
  let invoice_date: string | null = null;
  const d = t.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (d) { const dd = +d[1], mm = +d[2]; const yy = d[3].length === 2 ? 2000 + +d[3] : +d[3]; if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) invoice_date = `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`; }
  const po_number = (t.match(/\b([A-Z0-9]*-?PO-[A-Z0-9-]*\d)\b/i)?.[1]) ?? first(/(?:purchase\s*order|\bp\.?o\.?\b|order\s*(?:no|number)|ऑर्डर|खरीद\s*आदेश|खरेदी\s*आदेश)\s*(?:no\.?|number|क्र\.?|क्रमांक|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-/]*\d[A-Z0-9\-/]*)/i);
  const ifscRaw = t.toUpperCase().match(/\b[A-Z]{4}[0O][A-Z0-9]{6}\b/)?.[0] ?? null; // OCR often reads the zero as the letter O
  const ifsc = ifscRaw ? ifscRaw.slice(0, 4) + "0" + ifscRaw.slice(5) : null;
  const acct = first(/(?:a\/c|acct|account|खाता|खाते)(?:\s*(?:no\.?|number|क्र\.?|क्रमांक))?[^\d\n]{0,15}(\d[\d ]{4,22}\d)/i);
  return { invoice_number, amount, invoice_date, po_number, bank_account: acct ? acct.replace(/\s/g, "") : null, ifsc };
}
