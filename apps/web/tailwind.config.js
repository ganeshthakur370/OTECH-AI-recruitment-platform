export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0a0a0a",
        muted: "#5f6368",
        hairline: "#e7e7ea",
        tint: "#f7f7f8",
        accent: "#1f3bff",
        "accent-soft": "#eef1ff",
      },
      fontFamily: {
        heading: ['"Sora Variable"', "Sora", "Inter", "sans-serif"],
        body: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": "12px",
        xs: "13px",
        sm: "14px",
        base: "16px",
        lg: "20px",
        xl: "28px",
      },
      borderRadius: {
        DEFAULT: "8px",
        lg: "8px",
        xl: "12px",
      },
      boxShadow: {
        popover: "0 4px 24px rgba(0,0,0,0.08)",
        drawer: "-4px 0 24px rgba(0,0,0,0.10)",
      },
      transitionDuration: {
        fast: "150ms",
        mid: "200ms",
      },
    },
  },
  plugins: [],
};
