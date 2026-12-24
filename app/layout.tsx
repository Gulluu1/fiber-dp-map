import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/app/providers/AuthProvider";
import { ThemeProvider } from "@/app/providers/ThemeProvider";
import { Header } from "@/app/components/Header";
import { OfflineSupport } from "@/app/components/OfflineSupport";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Balaji Telecom — Fiber Map",
  description: "Balaji Telecom Fiber Map",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased min-h-screen flex flex-col text-emerald-950 dark:text-emerald-50">
        <ThemeProvider>
          <AuthProvider>
            <Header />
            <main className="flex-1 pt-16">{children}</main>
            <OfflineSupport />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
