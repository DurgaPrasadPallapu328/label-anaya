// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProductImageGallery } from "@/components/shop/product-image-gallery";
import { SizeGuide } from "@/components/shop/size-guide";
import { ProductPurchase } from "@/components/shop/product-purchase";
import { productIsUnavailable } from "@/lib/products";
import { getProducts } from "@/backend-api/products";
import { ProductInformationAccordion } from "@/components/shop/product-information";
import { RelatedProducts } from "@/components/shop/related-products";
import { Reviews } from "@/components/shop/reviews";
import { ProductPrice } from "@/components/shop/product-price";
import { ProductShare } from "@/components/shop/product-share";


type Props = { params: Promise<{ slug: string }> };

const getPageProducts = cache(getProducts);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPageProducts();
  const product = result.success ? result.data.find(product => product.slug === slug) : undefined;
  if (!product) return { title: "Product | Label Anaya" };
  const title = `${product.name} | Label Anaya`;
  const description = product.description?.trim() || `Explore ${product.name} at Label Anaya.`;
  const photo = product.images?.find(image => /front/i.test(image.label))?.src ?? product.image;
  const images = photo.startsWith("https://") ? [{ url: photo, alt: product.name }] : [];
  return {
    title, description,
    openGraph: { title, description, images, siteName: "Label Anaya" },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function ProductPage({ params }: Props) {
  return <><main id="main-content" className="product-listing-container py-4 sm:py-6">{await ProductDetails({ params })}</main></>;
}

async function ProductDetails({ params }: Props) {
  const { slug } = await params;
  const result = await getPageProducts();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }
  const products = result.data;
  const product = products.find((product) => product.slug === slug);
  if (!product) notFound();

  const category = { slug: product.categorySlug, name: product.categoryName };
  const images = product.images?.length ? product.images : [{ id: "main", src: product.image, alt: product.name, label: "Product image" }];
  return <SizeGuide key={product.id} product={product}>
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)]"><ProductImageGallery soldOut={productIsUnavailable(product)} images={images} productId={product.id} productName={product.name} />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h1 className="product-details-title min-w-0 text-olive">{product.name}</h1>
          <ProductShare name={product.name} slug={product.slug} />
        </div>
        <ProductPrice price={product.price} originalPrice={product.originalPrice} discountPercentage={product.discountPercentage} demoDiscount={product.demoDiscount} variant="details" />
        <ProductPurchase key={product.id} product={product} />
      </div>
    </div>
    <ProductInformationAccordion product={product} categoryName={category?.name} /><Reviews productId={product.id} /><RelatedProducts product={product} catalog={products} /></SizeGuide>;
}
