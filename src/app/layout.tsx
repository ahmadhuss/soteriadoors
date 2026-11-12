import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { Suspense } from "react";
import "./globals.css";
import { Providers } from "./providers";

/** Atome primary colour (same value as --color-primary in globals.css). */
const BRAND_COLOR = "#7209b7";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Atome Manufacturing", template: "%s · Atome" },
  description: "Atome Manufacturing — specification review, schedules, drawing revisions, costing and quotations for manufacturing projects.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      {/* Browser extensions often inject attributes onto <body> before hydration. */}
      <body suppressHydrationWarning>
        {/* Top progress bar on navigation: brand colour, no spinner, no glow/shadow. */}
        <Suspense fallback={null}>
          <NextTopLoader color={BRAND_COLOR} height={3} showSpinner={false} shadow={false} />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
