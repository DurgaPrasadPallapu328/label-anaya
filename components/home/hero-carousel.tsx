"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";

// Catalog roles sometimes point to the same photo under different URLs.
// Compare small thumbnails so only repeated poses get editorial crops.
function cropRepeats(panel: HTMLElement) {
  const images = panel.querySelectorAll("img");
  if (images.length !== 3 || !Array.from(images).every(image => image.naturalWidth)) return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 12;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  context.imageSmoothingQuality = "high";
  try {
    const samples = Array.from(images, image => {
      context.drawImage(image, 0, 0, 12, 12);
      return context.getImageData(0, 0, 12, 12).data;
    });
    images.forEach((image, index) => {
      if (!index) return;
      const repeated = samples.slice(0, index).some(other => {
        const difference = samples[index].reduce((sum, value, i) => sum + Math.abs(value - other[i]), 0);
        return difference / other.length < 5;
      });
      image.toggleAttribute("data-repeat", repeated);
    });
  } catch { /* Cross-origin photos can still be displayed without sampling. */ }
}

export function HeroCarousel({ children }: { children: ReactNode }) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const [frame, setFrame] = useState({ active: 0, previous: -1, backward: false });
  const [paused, setPaused] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const rotating = count > 1 && !paused && !hidden && !keyboardFocus;
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    track.current?.querySelectorAll<HTMLElement>(".hero-panel").forEach(cropRepeats);
  }, [children]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPaused(motion.matches);
    const syncVisibility = () => setHidden(document.hidden);
    syncMotion();
    syncVisibility();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      setFrame({ previous: frame.active, active: (frame.active + 1) % count, backward: false });
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [rotating, frame, count]);

  if (!count) return null;

  function move(step: number) {
    setFrame(({ active }) => ({
      previous: active, active: (active + step + count) % count, backward: step < 0,
    }));
  }

  return (
    <section className="hero-carousel" aria-label="Featured collections" aria-roledescription="carousel"
      data-backward={frame.backward}
      onPointerDown={() => setKeyboardFocus(false)}
      onFocus={e => setKeyboardFocus(e.target.matches(":focus-visible"))}
      onBlur={() => setKeyboardFocus(false)}
      onKeyDown={e => {
        setKeyboardFocus(true);
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const step = e.key === "ArrowLeft" ? -1 : 1;
        if (e.target instanceof HTMLAnchorElement) {
          e.currentTarget.querySelector<HTMLButtonElement>(step > 0 ? ".hero-next" : ".hero-prev")?.focus();
        }
        move(step);
      }}
      onTouchStart={e => {
        const touch = e.touches[0];
        start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={e => {
        if (!start.current) return;
        const touch = e.changedTouches[0];
        const dx = touch.clientX - start.current.x;
        const dy = touch.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > Math.max(40, Math.abs(dy))) move(dx < 0 ? 1 : -1);
      }}
    >
      <div ref={track} className="grid" aria-live={rotating ? "off" : "polite"}>
        {slides.map((slide, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}
            inert={i !== frame.active} aria-hidden={i !== frame.active}
            className="hero-panel"
            onLoadCapture={event => cropRepeats(event.currentTarget)}
            data-state={i === frame.active ? "active" : i === frame.previous ? "leaving" : "idle"}>
            {slide}
          </div>
        ))}
      </div>
      {count > 1 && <div className="hero-controls">
        {/* <button type="button" aria-label={paused ? "Play carousel" : "Pause carousel"} onClick={() => setPaused(!paused)}>
          {<span aria-hidden="true">{paused ? "▶" : "Ⅱ"}</span> }
        </button> */}
        <div className="hero-dots">
          {/* Form extensions can add fdprocessedid to carousel buttons before hydration. */}
          {slides.map((_, i) => (
            <button suppressHydrationWarning key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={frame.active === i}
              onClick={() => move(i - frame.active)} />
          ))}
        </div>
        <div className="flex justify-self-end">
          <button suppressHydrationWarning className="hero-prev" type="button" aria-label="Previous slide" onClick={() => move(-1)}>
            <span><Icon name="chevron" className="size-4 rotate-90" /></span>
          </button>
          <button suppressHydrationWarning className="hero-next" type="button" aria-label="Next slide" onClick={() => move(1)}>
            <span><Icon name="chevron" className="size-4 -rotate-90" /></span>
          </button>
        </div>
      </div>}
    </section>
  );
}
