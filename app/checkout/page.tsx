import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getProducts } from "@/backend-api/products";
import { CartCheckout } from "@/components/shop/cart-checkout";
import { BrandLoader } from "@/components/ui/brand-loader";
import { validBagSelection, validBuyNow } from "@/lib/checkout/buy-now";
import { preparePurchase } from "@/lib/product-purchase";

export const metadata: Metadata = { title: "Checkout | Label Anaya" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Selection({ searchParams }: Props) {
  const query = await searchParams;
  if (query.source === "bag" && Object.keys(query).length === 1) return <CartCheckout />;

  const invalid = <p role="alert">Choose an available product or open your bag to start checkout. <Link className="underline" href="/shop">Shop products</Link></p>;
  if (query.source === "bag") {
    const ids = typeof query.items === "string" ? query.items.split(",") : [];
    return validBagSelection(ids) ? <CartCheckout cartItemIds={ids} /> : invalid;
  }
  const selection = {
    requestId: query.requestId, productId: query.productId,
    variantId: query.variantId === "" ? null : query.variantId,
    quantity: typeof query.quantity === "string" ? Number(query.quantity) : 0,
  };
  if (query.source !== "buy-now" || !validBuyNow(selection)) return invalid;
  const result = await getProducts();
  if (!result.success) return <p role="alert">{result.message}</p>;
  const product = result.data.find(item => item.id === selection.productId);
  if (!product) return invalid;
  const variant = product.sizes?.find(option => option.variantId === selection.variantId);
  if (selection.variantId && !variant) return invalid;
  let selected;
  try {
    selected = preparePurchase(product, variant?.size ?? "", selection.quantity);
  } catch {
    return invalid;
  }
  return <CartCheckout direct={{ id: selection.requestId, product: selected, quantity: selection.quantity }} />;
}

export default function Page(props: Props) {
  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
    <Suspense fallback={<BrandLoader />}><Selection {...props} /></Suspense>
  </main>;
}
