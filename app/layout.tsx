import { WishlistBridge } from "@/components/shop/wishlist-controls";
import { Header } from "@/components/home/header";
import { BrandLoader } from "@/components/ui/brand-loader";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { WhatsAppContact } from "@/components/ui/whatsapp-contact";
import { InitialBrandLoader } from "@/components/ui/initial-brand-loader";
import { NavigationBrandLoader } from "@/components/ui/navigation-brand-loader";
import { Suspense } from "react";
import { SessionProvider } from "@/components/auth/session-provider";
import { CartSessionBridge } from "@/components/cart/cart-session-bridge";
import { MobileBackNavigation } from "@/components/ui/mobile-back-navigation";
import type { Metadata } from "next";
import "@fontsource-variable/josefin-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Label Anaya | The Anaya Edit — Collection 01",
  description:
    "Original designs & trend-inspired outfits crafted for you. Discover made-to-order kurtis, co-ord sets, dresses, ethnic wear, and western wear at Label Anaya.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <InitialBrandLoader />
        <SessionProvider><CartSessionBridge /><WishlistBridge /><NavigationBrandLoader>
          <a className="skip-link" href="#main-content">Skip to content</a>
          <Header />
          <Suspense fallback={null}><MobileBackNavigation /></Suspense>
          <Suspense fallback={<BrandLoader />}>{children}</Suspense>
          <CartDrawer />
          <WhatsAppContact />
        </NavigationBrandLoader></SessionProvider>
      </body>
    </html>
  );
}
