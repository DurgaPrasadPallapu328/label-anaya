import Image from "next/image";
import Link from "next/link";
import "./empty-collection.css";

export function EmptyCollection({ name }: { name: string }) {
  return (
    <section className="empty-collection">
      <div className="atelier-photo">
        <Image src="/images/atelier.webp" alt="" fill sizes="100vw" loading="eager" className="object-cover" />
      </div>
      <div className="relative px-[6%] py-10 text-[#402515]">
        <p className="flex items-center gap-5 text-xl tracking-[0.25em] text-[#88520d] uppercase [overflow-wrap:anywhere] after:h-px after:w-20 after:bg-current">
          {name}
        </p>
        <h2 className="my-6 text-[clamp(2rem,10vw,4rem)] leading-none tracking-tight md:text-[5.5vw]">
          Something new<br />
          <em>is in the making.</em>
        </h2>
        <p className="text-lg leading-snug md:text-[clamp(1.15rem,1.9vw,2rem)]">
          No pieces are available in this collection right now.<br />
          Please check back soon.
        </p>
        <Link href="/shop" className="mt-7 inline-flex min-h-12 items-center gap-3 rounded-lg bg-olive px-5 py-3 font-semibold text-white hover:bg-olive/90 md:text-xl">
          Explore other collections <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
