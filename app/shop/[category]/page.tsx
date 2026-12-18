// Keep the current page revealed while this route resolves its uncached data.
export const instant = false;
import { notFound } from "next/navigation";
import { getCategories } from "@/lib/category-api";
import { getProducts } from "@/lib/products";
import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { ProductGrid } from "@/components/shop/product-grid";


type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

export default async function CategoryPage({ params }: CategoryPageProps) {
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
