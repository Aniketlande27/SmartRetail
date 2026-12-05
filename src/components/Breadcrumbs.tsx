import { Link } from "react-router-dom";
export default function Breadcrumbs({ items }: { items: [string, string?][] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-500"><ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <li><Link to="/dashboard" className="hover:text-brand">Home</Link></li>
      {items.map(([label, to], i) => <li key={label} className="flex items-center gap-2"><span aria-hidden>›</span>{to ? <Link to={to} className="hover:text-brand">{label}</Link> : <span aria-current={i === items.length - 1 ? "page" : undefined} className="font-medium text-navy">{label}</span>}</li>)}
    </ol></nav>);
}
