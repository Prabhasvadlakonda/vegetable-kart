import type { Metadata, Viewport } from "next";

import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: {
    default: "Vegetable Kart — Fresh vegetables & groceries in Hyderabad",
    template: "%s · Vegetable Kart",
  },
  description:
    "Farm-fresh vegetables, fruits and daily groceries delivered across Hyderabad in 10–30 minutes. Handpicked quality, honest prices, live order tracking.",
  keywords: ["vegetables online", "Hyderabad grocery delivery", "fresh fruits", "quick commerce"],
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0f7a3d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
