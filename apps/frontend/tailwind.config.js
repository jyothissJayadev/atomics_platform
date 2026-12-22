export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // Dynamic viewport height utilities
      // h-dvh   → height: 100dvh  (tracks address bar collapse)
      // h-svh   → height: 100svh  (smallest viewport, bar always visible)
      // h-lvh   → height: 100lvh  (largest viewport, bar always hidden)
      // min-h-dvh / max-h-dvh follow the same pattern
      height: {
        dvh: "100dvh",
        svh: "100svh",
        lvh: "100lvh",
      },
      minHeight: {
        dvh: "100dvh",
        svh: "100svh",
        lvh: "100lvh",
      },
      maxHeight: {
        dvh: "100dvh",
        svh: "100svh",
        lvh: "100lvh",
      },
      keyframes: {
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.4s infinite",
      },
    },
  },
  plugins: [],
};
