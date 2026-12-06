import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/app/providers/AuthProvider";
import { Header } from "@/app/components/Header";

export const metadata: Metadata = {
  title: "Fiber DP Map - Balaji Telecom",
  description: "Fiber DP Map for Balaji Telecom",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-950 text-white min-h-screen flex flex-col">
        <AuthProvider>
          <Header />
          <main className="flex-1 pt-16">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}