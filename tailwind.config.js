export default {
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: { extend: {
    borderRadius: { "4xl": "2rem" },
    fontFamily: { landing: ["Space Grotesk", "ui-sans-serif", "system-ui", "sans-serif"], display: ["Sora", "ui-sans-serif", "system-ui", "sans-serif"],
    sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"] },
    colors: { navy: "rgb(var(--navy) / <alpha-value>)", brand: { DEFAULT: "rgb(var(--brand) / <alpha-value>)", dark: "rgb(var(--brand-dark) / <alpha-value>)" } } } },
  plugins: [],
};
