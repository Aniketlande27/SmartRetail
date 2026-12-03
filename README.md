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
