import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { ToastProvider } from "@/components/ui/client";
import { THEME_COOKIE } from "@/server/auth/config";
import { RegisterSW } from "@/components/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MineMe", template: "%s · MineMe" },
  description: "MineMe — Bolalar uchun mehr bilan",
  applicationName: "MineMe",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "MineMe", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdf6fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b10" },
  ],
};

// Разделы переводов, которые используют клиентские компоненты (useTranslations). Остальные остаются на сервере и в браузер не отправляются.
const CLIENT_NAMESPACES = ["auth", "catalog", "changePassword", "common", "errors", "expenses", "nav", "permGroups", "permissions", "pos", "pwa", "roles", "sales", "shops", "sizeGroups", "staff", "stock", "users"];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, messages, jar] = await Promise.all([getLocale(), getMessages(), cookies()]);
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <html lang={locale === "uz" ? "uz-Latn" : "ru"} data-theme={theme}>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider locale={locale} messages={Object.fromEntries(CLIENT_NAMESPACES.filter((k) => k in messages).map((k) => [k, (messages as Record<string, unknown>)[k]]))}>
          <ToastProvider>{children}</ToastProvider>
          <RegisterSW />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
