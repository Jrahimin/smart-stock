import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";

import "@/app/globals.css";
import { AppGoogleAnalytics } from "@/components/analytics/google-analytics";
import { VisitTracking } from "@/components/analytics/visit-tracking";
import { AppProviders } from "@/app/providers";
import { LOCALE_COOKIE_NAME, parseAppLocale } from "@/lib/locale/app-locale";
import { shareImages } from "@/lib/seo/share-image";
import { siteConfig } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.shortName}`,
  },
  description: siteConfig.defaultDescription,
  openGraph: { siteName: siteConfig.name, type: "website", images: shareImages("home", siteConfig.name) },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: [
      { url: "/dashboard/stockwealth-icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/dashboard/stockwealth-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/dashboard/stockwealth-icon-32.png",
    apple: "/dashboard/stockwealth-icon-180.png",
  },
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const locale = parseAppLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  return (
    <html lang={locale} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=JSON.parse(localStorage.getItem("smart-stock-workspace")||"null")?.state?.theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}` }} /></head>
      <body suppressHydrationWarning>
        <AppProviders>{children}</AppProviders>
        <VisitTracking />
      </body>
      <AppGoogleAnalytics />
    </html>
  );
}

