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
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0a0c0a] text-[#e8eae4] overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
