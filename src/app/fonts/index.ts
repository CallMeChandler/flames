import localFont from "next/font/local";
export { GeistSans } from "geist/font/sans";
export { GeistMono } from "geist/font/mono";

/** Shrikhand (SIL OFL 1.1), after hand-painted Indian signs. Names and big titles only. */
export const Shrikhand = localFont({
  src: "../../../node_modules/@fontsource/shrikhand/files/shrikhand-latin-400-normal.woff2",
  variable: "--font-shrikhand",
  display: "swap",
  weight: "400",
});

/** Kalam (SIL OFL 1.1), Indian Type Foundry. Everything a person wrote by hand. */
export const Kalam = localFont({
  src: [
    {
      path: "../../../node_modules/@fontsource/kalam/files/kalam-latin-400-normal.woff2",
      weight: "400",
    },
    {
      path: "../../../node_modules/@fontsource/kalam/files/kalam-latin-700-normal.woff2",
      weight: "700",
    },
  ],
  variable: "--font-kalam",
  display: "swap",
});
