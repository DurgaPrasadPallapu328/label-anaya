import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCategories } from "@/lib/category-api";
import { getProducts } from "@/lib/products";
import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { ProductGrid } from "@/components/shop/product-grid";
import { BrandLoader } from "@/components/ui/brand-loader";

type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

export default function CategoryPage({ params }: CategoryPageProps) {
  return (
    <Suspense fallback={<BrandLoader />}>
      <CategoryContent params={params} />
    </Suspense>
  );
}

async function CategoryContent({ params }: CategoryPageProps) {
  const { category: slug } = await params;

  const categories = await getCategories();

  const category = categories.find(
    (category) => category.slug === slug
  );

  if (!category) notFound();

  const categoryProducts = await getProducts(category.slug);

  return (
    <>
      <Breadcrumbs current={category.name} />
      <ProductGrid products={categoryProducts} />
    </>
  );
}