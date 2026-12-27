// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductImageGallery } from "@/components/shop/product-image-gallery";
import { SizeGuide } from "@/components/shop/size-guide";
import { ProductPurchase } from "@/components/shop/product-purchase";
import { productIsUnavailable } from "@/lib/products";
import { getProducts } from "@/api/products";
import { ProductInformationAccordion } from "@/components/shop/product-information";
import { RelatedProducts } from "@/components/shop/related-products";
import { Reviews } from "@/components/shop/reviews";
import { ProductPrice } from "@/components/shop/product-price";


type Props = { params: Promise<{ slug: string }> };

export default async function ProductPage({ params }: Props) {
  return <><main id="main-content" className="product-listing-container py-4 sm:py-6">{await ProductDetails({ params })}</main></>;
}

async function ProductDetails({ params }: Props) {
  const { slug } = await params;
  const result = await getProducts();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }
  const products = result.data;
  const product = products.find((product) => product.slug === slug);
  if (!product) notFound();

  const category = { slug: product.categorySlug, name: product.categoryName };
  const images = product.images?.length ? product.images : [{ id: "main", src: product.image, alt: product.name, label: "Product image" }];
  return <SizeGuide key={product.id} product={product}>
    <nav aria-label="Breadcrumb" className="mb-4 text-base text-muted sm:mb-6"><ol className="flex flex-wrap items-center gap-3"><li><Link href="/" className="hover:underline">Home</Link></li>{category && <><li aria-hidden="true">&gt;</li><li><Link href={`/shop/${category.slug}`} className="hover:underline">{category.name}</Link></li></>}<li aria-hidden="true">&gt;</li><li aria-current="page">{product.name}</li></ol></nav><div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)]"><ProductImageGallery soldOut={productIsUnavailable(product)} images={images} productId={product.id} productName={product.name} /><div className="min-w-0"><h1 className="product-details-title text-olive">{product.name}</h1><ProductPrice price={product.price} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} variant="details" /><ProductPurchase key={product.id} product={product} /></div></div><ProductInformationAccordion product={product} categoryName={category?.name} /><Reviews productId={product.id} /><RelatedProducts product={product} catalog={products} /></SizeGuide>;
}
