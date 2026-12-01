import type { Metadata, Viewport } from "next";
import { Fraunces, GeistMono, GeistSans } from "./fonts";
import { headers } from "next/headers";
import { Providers } from "@/components/providers";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FLAMES — More than a match.", template: "%s · FLAMES" },
  description:
    "Dating, friends and campus hangouts for adult BIT Mesra students. Private by default.",
  applicationName: "FLAMES",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "FLAMES", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
  formatDetection: { telephone: false, email: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFF4EB" },
    { media: "(prefers-color-scheme: dark)", color: "#151116" },
  ],
};

// Applies the saved theme before paint to avoid a flash. Theme choice is the only thing kept in localStorage.
const themeScript = `(function(){try{var t=localStorage.getItem('flames-theme');var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} ${Fraunces.variable}`}
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a
          href="#main"
          className="focus:bg-ink focus:text-bg sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
