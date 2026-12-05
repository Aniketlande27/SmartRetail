import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Landing from "../landing/Landing";
import { usePageMeta } from "../lib/useMeta";

// Public home page. Logged-in users go straight to their dashboard.
export default function Home() {
  const { session } = useAuth();
  usePageMeta("Inventory & billing for Indian shops", "Smart Retail helps shop owners scan, bill, track stock and accept UPI payments. Customers can order from a QR code with no login.", true);
  if (session) return <Navigate to="/dashboard" replace />;
  return <Landing />;
}
