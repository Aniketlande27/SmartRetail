import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import ComingSoon from "./pages/ComingSoon";
import NotFound from "./pages/NotFound";
import { NAV } from "./components/nav";
import { AuthProvider } from "./auth/AuthContext";
import RequireAuth from "./auth/RequireAuth";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import Inventory from "./pages/Inventory";
import Billing from "./pages/Billing";
import InvoiceView from "./pages/InvoiceView";
import Sales from "./pages/Sales";
import Customers from "./pages/Customers";
import Notifications from "./pages/Notifications";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import { Faq, Privacy } from "./pages/Public";
import Orders from "./pages/Orders";
import Storefront from "./pages/shop/Storefront";
import OrderStatus from "./pages/shop/OrderStatus";
import Join from "./pages/Join";
import ProductDetail from "./pages/ProductDetail";
import Consent from "./components/Consent";
import Payments from "./pages/Payments";
import Home from "./pages/Home";
import Suppliers from "./pages/Suppliers";
import Products from "./pages/Products";
import RegisterShop from "./pages/auth/RegisterShop";

export default function App() {
  return (
    <AuthProvider>
      <Consent />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/s/:code" element={<Storefront />} />
        <Route path="/o/:token" element={<OrderStatus />} />
        <Route path="/join/:token" element={<Join />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<RequireAuth needShop={false} />}><Route path="/register-shop" element={<RegisterShop />} /></Route>
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:id" element={<ProductDetail />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="billing" element={<Billing />} />
            <Route path="sales" element={<Sales />} />
            <Route path="orders" element={<Orders />} />
            <Route path="payments" element={<Payments />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Settings />} />
            <Route path="customers" element={<Customers />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="invoice/:id" element={<InvoiceView />} />
            {NAV.filter((n) => n.to !== "/" && n.to !== "/dashboard" && n.to !== "/products" && n.to !== "/inventory" && n.to !== "/billing" && n.to !== "/reports" && n.to !== "/settings" && n.to !== "/suppliers" && n.to !== "/payments" && n.to !== "/orders" && n.to !== "/sales" && n.to !== "/customers").map((n) => (
              <Route key={n.to} path={n.to.slice(1)} element={<ComingSoon title={n.label} phase={n.phase} />} />))}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
