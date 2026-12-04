import type { ReactNode } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "PROgestic",
  title: "PROgestic | لوحة الإدارة التنفيذية",
  description: "منصة PROgestic لإدارة الأعمال ومتابعة عمليات سلسلة الإمداد.",
  icons: {
    icon: "/brand/progestic-logo.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${geistSans.variable} ${geistMono.variable} min-h-full antialiased`}
    >
      <body className="min-h-screen bg-background font-sans text-foreground">
        <div className="min-h-screen md:flex">
          <Sidebar />
          <div className="min-w-0 flex-1 bg-background">
            <Topbar />
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
