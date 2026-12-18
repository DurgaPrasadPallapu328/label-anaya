import { HeroCarousel } from "./hero-carousel";
import Image, { getImageProps } from "next/image";
import Link from "next/link";


type HeroSlide = {
  desktop: string;
  mobile: string;
  alt: string;
  title: string;
  productName: string;
  href: `/${string}`;
  layout?: "reverse" | "portrait";
};

const heroSlides: HeroSlide[] = [
  {
    desktop: "/images/Anaya desktop-hero.png",
    mobile: "/images/Anaya mobile-hero.png",
    alt: "Anaya wearing a floral outfit from Collection 01",
    title: "Collection 01",
    productName: "Sage A-line Kurta Set",
    href: "/shop",
  },
  // Temporary campaign artwork until new desktop and mobile photos are available.
  {
    desktop: "/images/Anaya desktop-hero.png",
    mobile: "/images/Anaya mobile-hero.png",
    alt: "Anaya in a blush floral print",
    title: "Your Style",
    productName: "Sage A-line Kurta Set",
    href: "/shop",
    layout: "reverse",
  },
  {
    desktop: "/images/Anaya mobile-hero.png",
    mobile: "/images/Anaya mobile-hero.png",
    alt: "Portrait of Anaya in a pink floral outfit",
    title: "By Category",
    productName: "Sage A-line Kurta Set",
    href: "/shop",
    layout: "portrait",
  },
];

export function HeroSection() {
  return (
    <HeroCarousel>
      {heroSlides.map((slide, index) => {
        const portrait = slide.layout === "portrait";
        const { props: desktop } = getImageProps({
          src: slide.desktop, alt: slide.alt,
          width: portrait ? 1199 : 1672, height: portrait ? 1312 : 941,
          sizes: "100vw",
        });
        const Title = index === 0 ? "h1" : "h2";
        return (
          <div key={slide.title} className="hero relative isolate h-full overflow-hidden" data-layout={slide.layout}>
            <picture>
              <source media="(min-width: 48rem)" srcSet={desktop.srcSet} sizes={desktop.sizes} width={desktop.width} height={desktop.height} />
              <Image src={slide.mobile} alt={slide.alt} width={1199} height={1312} sizes="100vw"
                loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"}
                className="hero-image absolute" />
            </picture>
            <Link href={slide.href} className="hero-product-link" aria-label={`Shop ${slide.productName}`}>
              {/* <Title className="hero-product-name">{slide.productName}</Title> */}
            </Link>
          </div>
        );
      })}
    </HeroCarousel>

  );
}
