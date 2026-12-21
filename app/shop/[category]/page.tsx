// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import { notFound } from "next/navigation";
import { getCategories } from "@/api/categories";
import { getProducts } from "@/lib/products";
import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { ProductGrid } from "@/components/shop/product-grid";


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

  const categoryProducts = await getProducts(category.slug);

  return (
    <>
      <Breadcrumbs current={category.name} />
      <ProductGrid products={categoryProducts} />
    </>
  );
}
