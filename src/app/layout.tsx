// app/layout.tsx
import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "@tabler/icons-webfont/dist/tabler-icons.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "../app/globals.scss";
import { BRAND_LOGO_PUBLIC_PATH } from "@/lib/brandLogo";

import ClientProviders from "./providers"; // 👈 our client wrapper
import BootstrapJs from "@/core/common-components/bootstrap-js/bootstrapjs";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dashboard | Life Point Medical Centre - Electronic Medical Records System",
  description:
    "Life Point Medical Centre EMR is a modern, secure, and responsive electronic medical records management system.",
  icons: {
    icon: BRAND_LOGO_PUBLIC_PATH,
    shortcut: BRAND_LOGO_PUBLIC_PATH,
    apple: BRAND_LOGO_PUBLIC_PATH,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-bs-theme="light" data-scroll-behavior="smooth" className={spaceGrotesk.variable}>
      <body suppressHydrationWarning className={spaceGrotesk.className}>
        <ClientProviders>{children}</ClientProviders>
        <BootstrapJs/>
      </body>
    </html>
  );
}
