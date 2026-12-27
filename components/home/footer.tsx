import Image from "next/image";
import Link from "next/link";
import { CartDrawerButton } from "@/components/cart/cart-bag-link";
import { navigationCategories } from "@/lib/categories";
import { getWhatsAppUrl } from "@/lib/whatsapp";

const groups = [
  {
    title: "Shop",
    links: [
      { name: "Shop all", href: "/shop" },
      ...navigationCategories.map(({ name, slug }) => ({ name, href: `/shop/${slug}` })),
    ],
  },
  {
    title: "My account",
    links: [
      { name: "My profile", href: "/account/profile" },
      { name: "My orders", href: "/account/orders" },
      { name: "Saved addresses", href: "/account/addresses" },
      { name: "Wishlist", href: "/wishlist" },
      { name: "Shopping bag", href: null },
    ],
  },
];

const heading = "mb-3 text-xl text-[#efd19b]";

export async function Footer() {
  "use cache";

  const whatsapp = getWhatsAppUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);

  return (
    <footer className="border-t-2 border-[#c49a51] bg-olive-dark px-6 text-cream sm:px-12 lg:px-24 [&_a:focus-visible]:outline-cream [&_a:hover]:underline [&_a]:underline-offset-4">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 py-10 lg:grid-cols-[1.55fr_1fr_1fr_1.2fr] lg:gap-10 lg:py-14">
          <div className="col-span-2 text-center lg:col-span-1 lg:text-left">
            <Link href="/" className="inline-flex items-center gap-3">
              <Image src="/images/anaya-golden-monogram.png" alt="" width={54} height={57} />
              <span className="text-center uppercase">
                <span className="block text-xs tracking-[0.36em]">Label</span>
                <span className="text-3xl tracking-[0.12em]">Anaya</span>
              </span>
            </Link>
            <p className="mx-auto mt-4 max-w-64 leading-7 text-peach lg:ml-0">
              Original designs, made to order. From everyday kurtis to co-ord sets for special occasions.
            </p>
          </div>
          {groups.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className={heading}>{title}</h2>
              <ul>
                {links.map(({ name, href }) => (
                  <li key={href ?? name}>
                    {href ? <Link className="inline-block py-1.5" href={href}>{name}</Link> :
                      <CartDrawerButton className="inline-block py-1.5">{name}</CartDrawerButton>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <section className="col-span-2 border-t border-cream/20 pt-6 pr-12 lg:col-span-1 lg:border-0 lg:p-0">
            <h2 className={heading}>Get in touch</h2>
            <p className="mb-3 max-w-60 text-peach">Have a question about sizing or an order?</p>
            {whatsapp && (
              <a className="block w-fit py-2" href={whatsapp} target="_blank" rel="noopener noreferrer">
                Chat on WhatsApp <span aria-hidden="true">↗</span>
              </a>
            )}
            <a className="block w-fit py-2" href="https://www.instagram.com/styledbyanaya._/" target="_blank" rel="noopener noreferrer">
              Instagram <span aria-hidden="true">↗</span>
            </a>
          </section>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-[#efd19b]/35 py-5 pr-16 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-sm text-peach lg:pr-0">
          <small className="text-sm">© {new Date().getFullYear()} Label Anaya</small>
          <a className="py-2" href="#main-content">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
