import { Footer } from "@/components/home/footer";
import { Suspense } from "react";
import { HeroSection } from "@/components/home/hero-section";
import { TrustBenefits } from "@/components/home/trust-benefits";

import { CatalogGrid } from "@/components/shop/catalog-grid";

export default function Home() {
  return (
    <>


      <main id="main-content">
        <HeroSection />
        <div className="product-listing-container py-6">
          <Suspense fallback={<p role="status" className="py-6 text-center">Loading products...</p>}>
            <CatalogGrid />
          </Suspense>
        </div>

        <TrustBenefits />
      </main>
      <Footer />
    </>
  );
}
