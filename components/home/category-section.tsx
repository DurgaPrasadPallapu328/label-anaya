import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { Category } from "@/lib/categories";
import { getCategories } from "@/backend-api/categories";

export function CategoryCard({ category }: { category: Category }) {
  return (
    <Link
      href={`/shop/${category.slug}`}
      className="category-card flex min-w-0 items-center bg-peach hover:bg-peach-dark lg:flex-col lg:justify-center"
    >
      <span
        className="category-artwork relative block shrink-0 overflow-hidden"
        aria-hidden="true"
      >
        <Image
          src={category.image}
          alt=""
          width={1536}
          height={1024}
          sizes="(min-width: 1024px) 310px, (min-width: 640px) 250px, 30vw"
          className="category-source absolute"
        />
      </span>
      <span className="category-label">{category.name}</span>
    </Link>
  );
}

async function CategoryGrid() {
  const result = await getCategories();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }

  const categories = result.data;
  if (categories.length === 0) {
    return (
      <p className="py-6 text-center">
        No categories available.
      </p>
    );
  }

  return (
    <div className="category-grid grid grid-cols-2 lg:grid-cols-5">
      {categories.map((category) => (
        <CategoryCard key={category.id} category={category} />
      ))}
    </div>
  );
}

export function ShopByCategory() {
  return (
    <section
      className="category-section mx-auto"
      aria-labelledby="category-heading"
    >
      <div className="category-heading flex items-center justify-center">
        <span aria-hidden="true" />
        <h2 id="category-heading" className="shrink-0 font-semibold">
          Shop by Category
        </h2>
        <span aria-hidden="true" />
      </div>

      <Suspense
        fallback={
          <p className="py-6 text-center">
            Loading categories...
          </p>
        }
      >
        <CategoryGrid />
      </Suspense>
    </section>
  );
}
