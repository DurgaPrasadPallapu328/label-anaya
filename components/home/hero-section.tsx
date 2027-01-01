import Image from "next/image";
import Link from "next/link";
import { getProducts } from "@/backend-api/products";
import { productIsUnavailable } from "@/lib/products";
import { heroPhotos } from "@/lib/hero-photos";
import { HeroCarousel } from "./hero-carousel";

export async function HeroSection() {
  const result = await getProducts();
  const products = result.success ? result.data : [];
  const slides = products.filter(product => !productIsUnavailable(product))
    .flatMap(product => {
      const photos = heroPhotos(product);
      return photos ? [{ product, ...photos }] : [];
    }).slice(0, 5);

  return (
    <HeroCarousel>
      {slides.length ? slides.map(({ product, front, detail, back }, index) => (
        <Link key={product.id} href={`/products/${product.slug}`} prefetch={false}
          className="hero-product-link relative grid h-full w-full grid-cols-1 grid-rows-1 md:grid-cols-[3fr_4fr_3fr]" aria-label={`Shop ${product.name}`}>
          <span className="hero-front relative row-start-1 min-w-0 overflow-hidden md:col-start-2">
            <Image src={front.src} alt={front.alt} fill className="object-cover" sizes="(min-width: 768px) 40vw, 100vw"
              loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} />
          </span>
          <span className="hero-detail relative col-start-1 row-start-1 hidden min-w-0 overflow-hidden md:block">
            <Image src={detail.src} alt={detail.alt} fill className="object-cover" sizes="60vw" />
          </span>
          <span className="hero-back relative col-start-3 row-start-1 hidden min-w-0 overflow-hidden md:block">
            <Image src={back.src} alt={back.alt} fill className="object-cover" sizes="46vw" />
          </span>
          <span className="hero-shop">{/\bdress\b/i.test(product.name) ? "Shop the dress" : "Shop the look"}</span>
        </Link>
      )) : (
        <Link href="/shop" className="hero-product-link hero-fallback">
          <Image src="/images/Anaya desktop-hero.png" alt="Label Anaya collection" fill className="object-cover" sizes="100vw" loading="eager" />
          <span className="hero-shop">Shop the collection</span>
        </Link>
      )}
    </HeroCarousel>
  );
}
