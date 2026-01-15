import type { Metadata } from "next";
import "@/styles/globals.css";
import { clsx } from "clsx";
import { JetBrains_Mono } from "next/font/google";

const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Agentic CLI",
  description: "Modular agent CLI simulator with plugins, planning, and secure configuration"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={clsx("bg-black text-gray-50", jetbrainsMono.variable)}>{children}</body>
    </html>
  );
}
