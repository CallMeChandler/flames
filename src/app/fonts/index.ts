import localFont from "next/font/local";
export { GeistSans } from "geist/font/sans";
export { GeistMono } from "geist/font/mono";

/** Fraunces (SIL OFL 1.1), self-hosted from @fontsource-variable/fraunces. Display/editorial only. */
export const Fraunces = localFont({
  src: [
    {
      path: "../../../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2",
      style: "normal",
    },
    {
      path: "../../../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-italic.woff2",
      style: "italic",
    },
  ],
  variable: "--font-fraunces",
  display: "swap",
  weight: "100 900",
});
