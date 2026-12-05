import { Link } from "react-router-dom";
export default function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">This module is built in Phase {phase}.</p>
      <Link to="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand">Back to dashboard</Link>
    </div>);
}
