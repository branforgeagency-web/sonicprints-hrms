import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sonic Prints — HRMS & Business Management Portal",
  description:
    "Centralized Human Resource Management, Attendance, Payroll, Client Orders, Sales, Stock, and Finance Portal for Sonic Prints.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
        <Toaster position="top-right" richColors closeButton style={{ zIndex: 100 }} />
      </body>
    </html>
  );
}
