import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlowRelay - Webhook & API Automation Console",
  description:
    "Self-hosted webhook relay, signature verification, filtering, and retry delivery console for small teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f4f4f1] text-[#16181d]">{children}</body>
    </html>
  );
}
