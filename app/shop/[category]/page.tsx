// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategories } from "@/backend-api/categories";
import { CatalogGrid } from "@/components/shop/catalog-grid";


type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

const getPageCategories = cache(getCategories);

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category: slug } = await params;
  const result = await getPageCategories();
  const category = result.success ? result.data.find(category => category.slug === slug) : undefined;
  return { title: `${category?.name ?? "Shop"} | Label Anaya` };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { category: slug } = await params;

  const result = await getPageCategories();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }

  const category = result.data.find(
    (category) => category.slug === slug
  );

  if (!category) notFound();



  return (
    <>
      <h1 className="sr-only">{category.name}</h1>
      <Suspense fallback={<p role="status" className="py-6 text-center">Loading products...</p>}>
        <CatalogGrid category={category} />
      </Suspense>
    </>
  );
}
