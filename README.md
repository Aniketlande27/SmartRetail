# Smart Retail
Phase 1: layout + demo dashboard. Phase 2: Supabase auth, shop registration, schema + RLS.
Status: written offline; not installed or run by the author. Run `npm install && npm run build` and report errors.

## Supabase setup
1. Create a project at supabase.com. 2. SQL Editor: run supabase/migrations 001, 002, 003 in order.
3. Authentication > URL Configuration: Site URL `http://localhost:5173`, add Redirect URLs `http://localhost:5173/login` and `http://localhost:5173/reset-password`.
4. Copy `.env.example` to `.env`; fill URL and anon key (Project Settings > API). Never use the service_role key in the frontend.
5. `npm install && npm run dev`.
Dashboard figures are still demo data until Phase 3-6. Shop logo upload (Storage) is added with Settings in Phase 9.

## Deployment checklist (not yet verified on a live domain)
1. Run all migrations 001-008 (+007 grants). 2. Host `npm run build` output (`dist`) on Vercel/Netlify; set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and VITE_ALLOW_INDEXING=true on production only.
3. Supabase: Site URL + Redirect URLs = your domain; custom SMTP; Confirm email ON; CAPTCHA on sign-up; backups.
4. Replace YOUR-DOMAIN in public/robots.txt and public/sitemap.xml; fill the [PLACEHOLDERS] in the Privacy Policy.
5. HTTPS is provided by the host; confirm it on the real domain before claiming it. Submit the sitemap in Google Search Console after domain verification.
Not built (need credentials/providers): UPI QR + payment verification (Phase 7), WhatsApp sending (Phase 8), GA4 + consent banner, Turnstile CAPTCHA, product detail page + breadcrumbs, staff invites, 301 redirect rules.

## Testing the customer QR from a phone (local development)
The QR must point to an address the phone can reach, not `localhost`.
- Same Wi-Fi: run `ipconfig`, note the IPv4 address (e.g. 192.168.1.5), open `http://192.168.1.5:5173` on the PC, enter that address under Dashboard > Customer order QR > Update QR. Allow Node.js through Windows Firewall if prompted.
- Any network: run `npx cloudflared tunnel --url http://localhost:5173` (or ngrok), copy the https URL it prints, and enter it in the same box.
- Production: set VITE_PUBLIC_URL to your deployed https domain.

## Deploy on Vercel
Build script is `vite build` (fast, no type gate). Run `npm run typecheck` locally before deploying.
Env vars on Vercel: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_PUBLIC_URL (optional; the QR uses the live domain automatically), VITE_ALLOW_INDEXING (leave unset until the privacy policy placeholders are filled).
After deploying: set Supabase Site URL + Redirect URLs to the Vercel domain; replace YOUR-DOMAIN in public/robots.txt and public/sitemap.xml.

## Team, analytics, redirects
- Owners create staff invite links in Settings > Team (run migration 010). Invites last 7 days and work once.
- GA4: set VITE_GA_ID; analytics load only after consent and ids/tokens in URLs are replaced with placeholders.
- 301 redirects live in vercel.json (/dashboard -> /, /register -> /signup, /new-bill -> /billing). Add rows there for any retired URL.
- Replace YOUR-DOMAIN in index.html (canonical, og:image), robots.txt and sitemap.xml.
- confirm_payment() (migration 010) is for a payment webhook running with the service role AFTER signature verification. No provider webhook is included yet.

## Payments, negotiation, live updates
- Migration 011 adds price negotiation, settle_order_payment() and record_manual_payment(). Re-run 008 first (system-actor support), then 011.
- Payments page: UPI ID status, invoices waiting for payment (owner/manager records them), payment history.
- supabase/functions/payment-webhook is an UNTESTED Razorpay-shaped template; see the gateway steps in the chat answer.
- Dashboard, Sales, Inventory, Payments and Orders refresh themselves every 6-15 seconds.

## Own payment QR, themes
- Run migration 012. Owners upload their payment QR in Settings; staff and customers see the same image (customers type the amount; the owner confirms in their UPI app).
- Customer pages (/s/<code>, /o/<token>) are public and need no login. If a Vercel login appears, turn off Deployment Protection (Vercel Authentication) for production.
- Accent themes live in src/index.css (CSS variables) and are picked in Settings > Appearance.

## Landing page
- The public home page (`/`) lives in `src/landing/` (components, copy in `src/landing/data/content.js`). Logged-in users are sent to `/dashboard`.
- Its dark styles are scoped to the `.landing` wrapper in `src/index.css`, so the app keeps its own look.
- Needs `npm install` (adds framer-motion). Sample figures on the page are labelled "Sample data".

## Suppliers module (RP-1) and Stripe
- Run migration 013. Suppliers page: suppliers + purchase orders, invoice rules engine (duplicate, order/amount match, changed bank details, weekly budget, cash buffer), owner approval queue, test-mode payments, plain-language log with CSV export, demo week with known outcomes.
- Test mode only: payments are rows in supplier_payments. Use synthetic bank details.
- extract-invoice (AI reading of pasted text), create-checkout and stripe-webhook are UNTESTED templates in supabase/functions. Photos/scans, voice and Hindi/Marathi chat are not built.
- Stripe: see the steps in the chat answer. Set VITE_STRIPE_ENABLED=true only after deploying create-checkout and stripe-webhook.

## Sample data
Run migration 014, then Products > "Load sample data" (owner, empty catalogue). Files and expected results are in `sample-data/` (products.csv, customers.csv, TEST_SCENARIOS.md).

## Dark theme, OCR, voice
- Every app page uses the dark glass theme from the landing page (src/dark.css, class `app-dark` on <html>); printing still uses white. Remove the `classList.add("app-dark")` line in src/main.tsx to turn it off.
- Suppliers > Invoices can read a photo (free in-browser OCR, English/Hindi/Marathi), pasted text, or use AI (extract-invoice function, untested template).
- Suppliers > Voice assistant: chat or voice in English/Hindi/Marathi (read-only). Uses the browser's speech tools, or Bhashini through the `bhashini` function (untested template) when VITE_BHASHINI_ENABLED=true.
- Bhashini setup steps are in the chat answer. Run `npm install` (adds tesseract.js).

## Shop assistant (chatbot)
- A floating chat button on every logged-in page. Run migration 015. Works without any AI key: commands (open pages), sales analysis for any number of days, stock, orders, unpaid bills, supplier approvals, in English/Hindi/Marathi, with voice.
- It opens by itself with a short briefing on Orders, Inventory, Payments and Suppliers (toggle in the chat header).
- Security: read-only; data only through membership-checked database functions; can only open a fixed list of pages; chat history stays on the device and is wiped at logout; optional AI mode (shop-assistant function, untested template) uses the caller's own login, read-only tools and a rate limit.
