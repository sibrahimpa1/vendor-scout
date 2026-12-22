import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// One typeface for everything: Inter, with tabular figures for numbers.
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { template: "%s · Vendor Scout", default: "Vendor Scout · AI voice agent for vendor sourcing" },
  description: "Finds vendors near a US location, calls them, handles callbacks and puts the answers in one table for review.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  // Same as --bg in globals.css.
  themeColor: "#f7f3ec",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
