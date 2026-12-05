import { Link } from "react-router-dom";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="text-6xl font-bold text-brand">404</div>
      <h1 className="mt-2 text-xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">The page you opened doesn't exist or has moved.</p>
      <Link to="/dashboard" className="mt-5 inline-block rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white">Go to dashboard</Link>
    </div>);
}
