function burst(source: HTMLElement) {
  const card = source.parentElement;
  const icon = source.querySelector("svg");
  if (!card || !icon) return;

  const layer = document.createElement("span");
  layer.className = "wishlist-celebration";
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:11";
  card.append(layer);
  const bounds = layer.getBoundingClientRect();
  const button = source.getBoundingClientRect();
  const size = Math.min(104, bounds.width * .38, bounds.height * .55);
  const x = bounds.width / 2;
  const y = Math.min(bounds.height * .4, Math.max(size, (innerHeight - bounds.top) * .42));
  const dx = button.left + button.width / 2 - bounds.left - x;
  const dy = button.top + button.height / 2 - bounds.top - y;
  const heart = icon.cloneNode(true) as SVGSVGElement;
  heart.removeAttribute("class");
  heart.style.cssText = `position:absolute;left:${x-size/2}px;top:${y-size/2}px;width:${size}px;height:${size}px;fill:#cf2854;stroke:#fff4e6;stroke-width:1;filter:drop-shadow(0 5px 8px #54152b55)`;
  layer.append(heart);

  // Fly from the tapped icon, spring up, then burst into smaller hearts.
  const pop = heart.animate([
    { transform: `translate(${dx}px,${dy}px) scale(.22)`, easing: "ease-out" },
    { transform: `translateY(${size*.35}px) scale(.78) rotate(-12deg)`, offset: .4, easing: "ease-out" },
    { transform: "scale(1.08) rotate(6deg)", offset: .72 },
    { transform: "scale(.92)", offset: .85 },
    { transform: "scale(1.25)", opacity: 1, offset: .94 },
    { transform: "scale(1.4)", opacity: 0 },
  ], { duration: 500, fill: "forwards" });

  const colors = ["#cf2854", "#ff7395", "#b51846", "#ffacc2", "#ef426c"];
  const pieces = Array.from({ length: 28 }, (_, i) => {
    const piece = heart.cloneNode(true) as SVGSVGElement;
    const width = Math.max(10, size * (.13 + (i % 4) * .035));
    const tilt = (i * 23 % 70) - 35;
    const angle = i * 2.4;
    const distance = size * (.55 + (i * 29 % 70) / 100);
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance - size * .25;
    const color = colors[i % colors.length];
    piece.style.cssText = `position:absolute;left:${x-width/2}px;top:${y-width/2}px;width:${width}px;height:${width}px;fill:${color};stroke:#fff4e6;stroke-width:.9;filter:drop-shadow(0 1px 1px #47152636)`;
    layer.append(piece);
    return piece.animate([
      { transform: "scale(0)", opacity: 0, easing: "ease-out" },
      { opacity: 1, offset: .06 },
      { transform: `translate(${tx}px,${ty}px) rotate(${tilt}deg)`, opacity: 1, offset: .36, easing: "ease-in" },
      { transform: `translate(${tx*1.2}px,${ty+size*1.7}px) rotate(${-tilt}deg) scale(.6)`, opacity: 0 },
    ], { delay: 450, duration: 650 + i % 5 * 60, fill: "both" }).finished;
  });
  void Promise.allSettled([pop.finished, ...pieces]).then(() => layer.remove());
}
export function prepareWishlistFeedback(source: HTMLElement) {
  return () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !source.animate) return;
    burst(source);
  };
}
