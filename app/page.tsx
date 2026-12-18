import { HeroSection } from "@/components/home/hero-section";
import { TrustBenefits } from "@/components/home/trust-benefits";

import { ProductGrid } from "@/components/shop/product-grid";
import { getProducts } from "@/lib/products";

export default async function Home() {
  return (
    <>


      <main id="main-content">
        <HeroSection />
        <div className="product-listing-container py-6">
          <ProductGrid products={await getProducts()} />
        </div>

        <TrustBenefits />
      </main>
    </>
  );
}
