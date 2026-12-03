import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// host: true lets phones on the same Wi-Fi open the dev server; allowedHosts: true lets tunnel domains (cloudflared/ngrok) through.
export default defineConfig({ plugins: [react()], server: { host: true, allowedHosts: true } });
