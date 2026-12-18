"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import "./hero-carousel.css";

export function HeroCarousel({ children }: { children: ReactNode }) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const [frame, setFrame] = useState({ active: 0, previous: -1, backward: false });
  const [paused, setPaused] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const rotating = count > 1 && !paused && !hidden && !keyboardFocus;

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
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [rotating, frame, count]);

  if (!count) return null;
  if (count === 1) return slides[0];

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
      <div className="grid" aria-live={rotating ? "off" : "polite"}>
        {slides.map((slide, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}
            inert={i !== frame.active} aria-hidden={i !== frame.active}
            className="hero-panel"
            data-state={i === frame.active ? "active" : i === frame.previous ? "leaving" : "idle"}>
            {slide}
          </div>
        ))}
      </div>
      <div className="hero-controls">
        {/* <button type="button" aria-label={paused ? "Play carousel" : "Pause carousel"} onClick={() => setPaused(!paused)}>
          {<span aria-hidden="true">{paused ? "▶" : "Ⅱ"}</span> }
        </button> */}
        <div className="hero-dots">
          {slides.map((_, i) => (
            <button key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={frame.active === i}
              onClick={() => move(i - frame.active)} />
          ))}
        </div>
        <div className="flex justify-self-end">
          <button className="hero-prev" type="button" aria-label="Previous slide" onClick={() => move(-1)}>
            <span><Icon name="chevron" className="size-4 rotate-90" /></span>
          </button>
          <button className="hero-next" type="button" aria-label="Next slide" onClick={() => move(1)}>
            <span><Icon name="chevron" className="size-4 -rotate-90" /></span>
          </button>
        </div>
      </div>
    </section>
  );
}
