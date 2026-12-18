export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>


      <main id="main-content" className="shop-layout product-listing-container py-8 sm:py-12">{children}</main>
    </>
  );
}
