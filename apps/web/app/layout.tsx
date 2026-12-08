import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { currentLocale } from "@/i18n/request";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-deva", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return { title: t("appName"), description: t("appTagline") };
}

const CLIENT_NAMESPACES = new Set(["common", "error", "upload", "doc", "viewer", "ai", "check", "suggested", "action", "dialog", "inspection", "login", "signup", "apply", "farmerApp", "lang"]);

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1c5e33" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await currentLocale();
  const all = await getMessages();
  // Only namespaces client components use are sent to the browser (light pages on weak networks).
  const messages = Object.fromEntries(Object.entries(all).filter(([k]) => CLIENT_NAMESPACES.has(k)));
  return (
    <html lang={locale} className={`${inter.variable} ${deva.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans">
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Kolkata">
          <Header />
          {children}
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
