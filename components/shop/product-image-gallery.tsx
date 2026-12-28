"use client";

import { StockRibbon } from "./stock-ribbon";
import { Icon } from "@/components/ui/icon";
import Image from "next/image";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ProductImage } from "@/lib/products";
import { WishlistHeart } from "./wishlist-controls";
import "./product-image-gallery.css";

const PREVIOUS = -1;
const NEXT = 1;

export function ProductImageGallery({ images, productId, productName, soldOut }: { soldOut?: boolean; images: readonly ProductImage[]; productId?: string; productName?: string }) {
  return <Gallery soldOut={soldOut} key={JSON.stringify(images)} images={images} productId={productId} productName={productName} />;
}

function Gallery({ images, productId, productName, soldOut }: { soldOut?: boolean; images: readonly ProductImage[]; productId?: string; productName?: string }) {
  const [selected, setSelected] = useState(0);
  const [failed, setFailed] = useState<readonly string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const thumbnails = useRef<(HTMLButtonElement | null)[]>([]);
  const gallery = useRef<HTMLElement>(null);
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const slide = useRef<{ direction: number; target: number; animations: Animation[] } | null>(null);
  const suppressClick = useRef(false);
  const titleId = useId();
  const mainId = useId();
  const image = images[selected];
  const source = (view: ProductImage) => failed.includes(view.src) ? "/images/product-placeholder.svg" : view.src;
  const markFailed = (src: string) => setFailed((previous) => previous.includes(src) ? previous : [...previous, src]);

  if (!image) return <p className="flex aspect-[4/5] items-center justify-center rounded-xl bg-peach text-muted">Product image unavailable</p>;

  function move(direction: number) {
    const surface = dialog.current?.open
      ? dialog.current.querySelector<HTMLElement>(".product-gallery-swipe-surface")
      : trigger.current;
    if (!surface || images.length < 2) return;
    prepareSlide(surface, direction);
    settleSwipe(true);
  }

  function startSwipe(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || images.length < 2) return;
    slide.current?.animations.forEach(animation => animation.cancel());
    slide.current = null;
    suppressClick.current = false;
    swipeStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragSwipe(event: PointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!slide.current && (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(event.clientY - start.y) * 1.25)) return;
    const direction = dx > 0 ? PREVIOUS : NEXT;
    if (slide.current?.direction !== direction) prepareSlide(event.currentTarget, direction);
    const progress = Math.min(1, Math.abs(dx) / event.currentTarget.clientWidth);
    slide.current?.animations.forEach(animation => { animation.currentTime = progress * 240; });
  }

  function prepareSlide(surface: HTMLElement, direction: number) {
    slide.current?.animations.forEach(animation => animation.cancel());
    const frames = surface.querySelectorAll(".product-gallery-image");
    const target = (selected + direction + images.length) % images.length;
    const animations = [frames[selected], frames[target]].map((frame, index) => {
      const offset = index * direction;
      const animation = frame.animate([
        { transform: `translateX(${offset * 100}%)`, opacity: 1 },
        { transform: `translateX(${(offset - direction) * 100}%)`, opacity: 1 },
      ], { duration: 240, fill: "both" });
      animation.pause();
      animation.currentTime = 0;
      return animation;
    });
    slide.current = { direction, target, animations };
  }

  function settleSwipe(advance: boolean) {
    const current = slide.current;
    if (!current) return;
    if (advance) setSelected(current.target);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const animation of current.animations) {
      if (reduce || animation.currentTime === (advance ? 240 : 0)) animation.cancel();
      else {
        animation.onfinish = () => animation.cancel();
        animation.playbackRate = advance ? 1 : -1;
        animation.play();
      }
    }
  }

  function finishSwipe(event: PointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    if (!start || start.id !== event.pointerId) return;
    dragSwipe(event);
    swipeStart.current = null;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    suppressClick.current = !!slide.current || Math.abs(dx) > 10 || Math.abs(dy) > 10;
    const threshold = Math.max(32, Math.min(64, event.currentTarget.clientWidth * .12));
    const advance = Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.25;
    settleSwipe(advance);
  }

  function cancelSwipe(event: PointerEvent<HTMLElement>) {
    if (swipeStart.current?.id !== event.pointerId) return;
    settleSwipe(false);
    swipeStart.current = null;
    suppressClick.current = true;
  }

  const swipeHandlers = {
    onPointerDown: startSwipe, onPointerMove: dragSwipe, onPointerUp: finishSwipe,
    onPointerCancel: cancelSwipe, onLostPointerCapture: cancelSwipe,
  };

  function imageKey(event: KeyboardEvent<HTMLElement>) {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? PREVIOUS : NEXT);
  }

  function thumbnailKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (["ArrowDown", "ArrowRight"].includes(event.key)) next = (index + 1) % images.length;
    else if (["ArrowUp", "ArrowLeft"].includes(event.key)) next = (index - 1 + images.length) % images.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = images.length - 1;
    else return;
    event.preventDefault();
    setSelected(next);
    thumbnails.current[next]?.focus({ preventScroll: true });
    thumbnails.current[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <section ref={gallery} aria-label="Product image gallery" className="product-gallery">
      <div className="product-gallery-layout">
        <div className="product-gallery-thumbnail-column">
        <div aria-label="Product image views" className="product-gallery-thumbnails">
          {images.map((view, index) => <button key={view.id} ref={(element) => { thumbnails.current[index] = element; }} type="button" aria-label={`Show ${view.label}`} aria-pressed={index === selected} aria-controls={mainId} onClick={() => setSelected(index)} onKeyDown={(event) => thumbnailKey(event, index)} className={`product-gallery-thumbnail relative shrink-0 overflow-hidden rounded-lg border-2 bg-peach lg:focus-visible:outline-offset-[-2px] ${index === selected ? "border-olive" : "border-transparent hover:border-olive/40"}`}><Image src={source(view)} alt={view.alt} onError={() => markFailed(view.src)} fill sizes="76px" className="object-contain" draggable={false} /></button>)}
        </div>
        </div>
        <div className="product-gallery-main overflow-hidden rounded-xl bg-peach">
          <button ref={trigger} id={mainId} type="button" aria-label={`Enlarge: ${image.alt}`} aria-haspopup="dialog"
            {...swipeHandlers} onKeyDown={imageKey}
            onClick={event => {
              if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return; }
              suppressClick.current = false;
              dialog.current?.showModal();
            }} className="product-gallery-swipe-surface absolute inset-0 block h-full w-full p-0">
            {images.map((view, index) => <Image key={view.id} src={source(view)} alt={index === selected ? view.alt : ""} data-cart-flight-source={index === selected ? "true" : undefined} aria-hidden={index !== selected} onError={() => markFailed(view.src)} fill sizes="(min-width: 1280px) 620px, (min-width: 1024px) 50vw, 100vw" draggable={false} className={`product-gallery-image ${index === selected ? "is-active" : ""}`} />)}
            {soldOut && <StockRibbon />}
          </button>
          {images.length > 1 && <GalleryArrows onPrevious={() => move(PREVIOUS)} onNext={() => move(NEXT)} />}
          {productId && productName && <WishlistHeart id={productId} name={productName} className="absolute right-3 top-3 z-10" />}
        </div>
      </div>
      <p className="sr-only" role="status">Image {selected + 1} of {images.length}: {image.label}</p>
      <dialog ref={dialog} aria-labelledby={titleId} className="fixed inset-0 m-auto h-[92dvh] max-h-[92dvh] w-[96vw] max-w-5xl rounded-xl bg-cream" onClose={() => trigger.current?.focus({ preventScroll: true })} onKeyDown={imageKey} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="flex h-full flex-col p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 id={titleId} className="text-xl text-olive">{image.label}</h2><button autoFocus type="button" className="min-h-11 rounded px-4 text-olive hover:bg-peach" onClick={() => dialog.current?.close()}>Close</button></div>
          <div className="relative my-4 min-h-0 flex-1 overflow-hidden">
            <div className="product-gallery-swipe-surface absolute inset-0" {...swipeHandlers}>
              {images.map((view, index) => <Image key={view.id} src={source(view)} alt={index === selected ? view.alt : ""} aria-hidden={index !== selected} onError={() => markFailed(view.src)} fill sizes="(min-width: 1024px) 960px, 96vw" draggable={false} className={`product-gallery-image ${index === selected ? "is-active" : ""}`} />)}
            </div>
            {images.length > 1 && <GalleryArrows onPrevious={() => move(PREVIOUS)} onNext={() => move(NEXT)} />}
          </div>
          {images.length > 1 && <p className="text-center text-olive" aria-live="polite">{selected + 1} / {images.length}</p>}
        </div>
      </dialog>
    </section>
  );
}

function GalleryArrows({ onPrevious, onNext }: { onPrevious: () => void; onNext: () => void }) {
  return <>
    <button type="button" aria-label="Previous image" className="product-gallery-arrow product-gallery-arrow-previous" onClick={onPrevious}><Icon name="chevron" className="rotate-90" /></button>
    <button type="button" aria-label="Next image" className="product-gallery-arrow product-gallery-arrow-next" onClick={onNext}><Icon name="chevron" className="-rotate-90" /></button>
  </>;
}
