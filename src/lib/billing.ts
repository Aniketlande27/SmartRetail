// Preview maths only (integer paise, no floats for money). The database recalculates everything on save.
export type Line = { key: string; product_id: string | null; name: string; barcode: string | null; unit: string; qty: number; price: number; gst: number; disc: number; stock: number | null };
export function lineCalc(l: Line) {
  const gross = Math.round(l.qty * Math.round(l.price * 100));
  const disc = Math.round((gross * l.disc) / 100);
  const tax = Math.round(((gross - disc) * l.gst) / 100);
  return { gross, disc, tax, total: gross - disc + tax };
}
export function totals(lines: Line[]) {
  let gross = 0, disc = 0, tax = 0;
  for (const l of lines) { const c = lineCalc(l); gross += c.gross; disc += c.disc; tax += c.tax; }
  const raw = gross - disc + tax, total = Math.round(raw / 100) * 100;
  return { gross, disc, tax, total, roundOff: total - raw, items: lines.length, qty: lines.reduce((s, l) => s + l.qty, 0) };
}
export const rs = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
