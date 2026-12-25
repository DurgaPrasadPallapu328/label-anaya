import type { Metadata } from "next";

import { CartClient } from "@/components/cart/cart-client";

export const metadata: Metadata = { title: "Your Cart | Label Anaya" };

export default function CartPage() {
  return (
    <>


      <main id="main-content" className="cart-page">
        <CartClient />
      </main>
    </>
  );
}
