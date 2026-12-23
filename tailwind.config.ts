import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        gov: {
          navy: "#071D41",
          blue: "#1351B4",
          blueDark: "#0C326F",
          blueLight: "#E8F0FE",
          green: "#168821",
          yellow: "#FFCD07",
          surface: "#F8F9FA",
        },
      },
    },
  },
  plugins: [],
};

export default config;
