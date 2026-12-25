// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCategories } from "@/api/categories";
import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { CatalogGrid } from "@/components/shop/catalog-grid";


type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { category: slug } = await params;

  const result = await getCategories();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }

  const category = result.data.find(
    (category) => category.slug === slug
  );

  if (!category) notFound();



  return (
    <>
      <Breadcrumbs current={category.name} />
      <Suspense fallback={<p role="status" className="py-6 text-center">Loading products...</p>}>
        <CatalogGrid category={category.slug} />
      </Suspense>
    </>
  );
}
