import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: "#FFF8F0",
        blush: "#FFD9E3",
        pink: {
          50: "#FFF5F8",
          100: "#FFE4EE",
          200: "#FFC9DE",
          300: "#FFA3C6",
          400: "#FF7BAB",
          500: "#FF5C97",
        },
        peach: {
          100: "#FFE8D6",
          200: "#FFD3B0",
          300: "#FFB184",
          400: "#FF8F5E",
          500: "#FF7043",
        },
        lavender: {
          100: "#F0EAFF",
          200: "#DDD0FF",
          300: "#C3B0FA",
          400: "#A183F5",
          500: "#8A63EF",
        },
        mint: {
          100: "#E2F8EE",
          200: "#C4F0DA",
          300: "#8FE3BB",
          400: "#54D199",
          500: "#2BB87E",
        },
      },
      fontFamily: {
        sans: ["ui-rounded", "SF Pro Rounded", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 10px 30px -12px rgba(255, 122, 162, 0.45)",
        cozy: "0 20px 50px -20px rgba(214, 130, 170, 0.55)",
      },
      keyframes: {
        "wiggle": {
          "0%, 100%": { transform: "rotate(-3deg)" },
          "50%": { transform: "rotate(3deg)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-10px)" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "0.9", transform: "scale(1.08)" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.6)" },
          "70%": { opacity: "1", transform: "scale(1.08)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200px 0" },
          "100%": { backgroundPosition: "200px 0" },
        },
      },
      animation: {
        wiggle: "wiggle 2.4s ease-in-out infinite",
        float: "float 5s ease-in-out infinite",
        "pulse-glow": "pulse-glow 2.4s ease-in-out infinite",
        "fade-in-up": "fade-in-up 0.6s ease-out both",
        "pop-in": "pop-in 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both",
        shimmer: "shimmer 2.5s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
