"use client";

import Image from "next/image";
import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import type { Product } from "@/lib/products";
import { Icon } from "@/components/ui/icon";
import { ProductPrice } from "./product-price";
import "./size-guide.css";

// Reference measurements in inches. Replace with approved garment specifications.
const sizes = ["S", "M", "L", "XL", "XXL"];
const measures = [
  { name: "Bust", values: [36, 38, 40, 42, 44], tip: "Wrap the tape around the fullest part of your bust, keeping it level across your back." },
  { name: "Waist", values: [32, 34, 36, 38, 40], tip: "Measure around your natural waist, just above your navel. Breathe normally." },
  { name: "Hips", values: [40, 42, 44, 46, 48], tip: "Stand with your feet together and measure around the fullest part of your hips." },
  { name: "Shoulder", values: [14, 14.5, 15, 15.5, 16], tip: "Measure across your upper back from one shoulder point to the other." },
  { name: "Armhole", values: [16, 17, 18, 19, 20], tip: "Loop the tape over your shoulder and under your arm, leaving room to move." },
];

const GuideContext = createContext<{
  size: string;
  setSize: (size: string) => void;
  openGuide: () => void;
} | null>(null);

export function useSizeGuide() {
  const guide = useContext(GuideContext);
  if (!guide) throw new Error("SizeGuide is missing");
  return guide;
}

function MeasuringGuide() {
  return <>
    <p className="mb-5 text-muted">Use a soft measuring tape over light clothing. Keep it snug without pulling tight.</p>
    <div className="grid items-start gap-5 sm:grid-cols-[34%_1fr]">
      <svg viewBox="0 0 190 300" className="mx-auto w-36 sm:w-full" aria-hidden="true">
        <ellipse cx="95" cy="150" rx="93" ry="148" fill="#f4e7d7"/>
        <g fill="#fffaf4" stroke="#665334" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M83 23v14Q78 43 54 47Q41 50 40 77L25 177l10 4 23-83 6 26Q39 182 58 231l9 43h56l9-43q19-49-6-107l6-26 23 83 10-4-15-100q-1-27-14-30-24-4-29-10V23Z"/>
          <path d="M54 47Q72 77 58 98l6 26Q46 167 47 218Q95 233 143 218q1-51-17-94l6-26q-14-21 4-51l-15-3q-26 47-52 0Z" fill="#dfe2ca"/>
          <path d="M64 124q31 6 62 0M95 127v96M69 44q26 62 52 0" fill="none" stroke="#aa854e"/>
        </g>
        <g stroke="#454f20" strokeWidth="2" fill="none" strokeDasharray="4 2">
          <path d="M55 86H135M63 125h64M52 169h86M54 48h82"/>
          <ellipse cx="136" cy="70" rx="11" ry="23" transform="rotate(-9 136 70)"/>
        </g>
        {[[57,86],[65,125],[54,169],[55,48],[149,69]].map(([x,y],i) =>
          <g key={x}><circle cx={x} cy={y} r="10" fill="#454f20"/><text x={x} y={y+4} fill="white" fontSize="13" textAnchor="middle">{i+1}</text></g>)}
      </svg>
      <ol className="space-y-4">{measures.map(({name,tip},i) =>
        <li key={name} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-olive text-sm text-white">{i+1}</span>
          <div><strong className="text-olive">{name}</strong><p className="text-muted">{tip}</p></div>
        </li>)}</ol>
    </div>
  </>;
}

export function SizeGuide({ product, children }: { product: Product; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [size, setSize] = useState("");
  const [draft, setDraft] = useState("");
  const [metric, setMetric] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const options = product.sizes ?? [];
  const reference = draft.toUpperCase() === "2XL" ? "XXL" : draft.toUpperCase();
  const available = options.some(o => o.size === draft && o.enabled && o.maxQuantity !== 0) && product.available !== false;

  function openGuide() {
    setDraft(size);
    setInstructions(false);
    dialog.current?.showModal();
  }

  return <GuideContext.Provider value={{ size, setSize, openGuide }}>
    {children}
    <dialog ref={dialog} aria-labelledby={title} className="size-guide"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-olive/20 px-5 py-3 sm:px-8">
          <h2 id={title} className="text-2xl text-olive">Size guide</h2>
          <button type="button" className="icon-button" aria-label="Close size guide" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-8">
          <div className="flex items-center gap-4 py-5">
            <Image src={product.image || "/images/product-placeholder.svg"} alt="" width={68} height={88} loading="lazy" className="h-22 w-17 rounded-md bg-peach object-contain"/>
            <div><p className="text-xs tracking-[.18em] text-muted">LABEL ANAYA</p>
              <h3 className="mt-1 text-xl text-olive">{product.name}</h3>
              <ProductPrice price={product.price} originalPrice={product.originalPrice} discountPercentage={product.discountPercentage} demoDiscount={product.demoDiscount} align="start"/>
            </div>
          </div>
          <div className="mb-5 flex border-b border-olive/20" role="group" aria-label="Size guide views">
            {["Size Chart","How to measure"].map((label,i) =>
              <button key={label} type="button" aria-pressed={instructions === !!i} onClick={() => setInstructions(!!i)}
                className="min-h-12 flex-1 border-b-2 border-transparent text-muted aria-pressed:border-olive aria-pressed:font-bold aria-pressed:text-olive">{label}</button>)}
          </div>
          {instructions ? <MeasuringGuide /> : <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg text-olive">Reference measurements</h3>
              <div role="group" aria-label="Measurement units" className="rounded-full border border-olive/30 p-1">
                {["Inches","cm"].map((unit,i) => <button type="button" key={unit} aria-pressed={metric === !!i} onClick={() => setMetric(!!i)}
                  className="min-h-9 rounded-full px-4 text-olive aria-pressed:bg-olive aria-pressed:text-white">{unit}</button>)}
              </div>
            </div>
            <table className="fit-table">
              <caption className="sr-only">Sample measurements in {metric ? "centimetres" : "inches"}</caption>
              <thead><tr><th scope="col">Size</th>{sizes.map(s => <th key={s} scope="col" data-selected={s === reference}>{s}</th>)}</tr></thead>
              <tbody>{measures.map(({name,values}) => <tr key={name}>
                <th scope="row">{name}</th>
                {values.map((n,i) => <td key={sizes[i]} data-selected={sizes[i] === reference}>{metric ? Number((n*2.54).toFixed(1)) : n}</td>)}
              </tr>)}</tbody>
            </table>
            <p className="mt-4 text-sm leading-6 text-muted">Example measurements only. Please confirm the fit with Label Anaya before ordering.</p>
            {draft && !sizes.includes(reference) && <p className="mt-2" role="status">Measurements for {draft} are not available.</p>}
            {product.fit && <p className="mt-4 rounded-lg bg-peach p-4">{product.fit}</p>}
          </>}
        </div>
        <footer className="border-t border-olive/20 bg-cream px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-8">
          {options.length > 0 && product.available !== false ? <>
            <div className="mb-3 flex items-center gap-3">
              <span className="shrink-0">Select size</span>
              <div role="group" aria-label="Product sizes" className="flex gap-2 overflow-x-auto p-1">
                {options.map(o => <button type="button" key={o.variantId} disabled={!o.enabled || o.maxQuantity === 0}
                  onClick={() => setDraft(o.size)} aria-pressed={draft === o.size}
                  className="min-h-11 min-w-11 rounded-md border border-olive/40 px-2 focus-visible:outline-offset-1 disabled:line-through disabled:opacity-50 aria-pressed:bg-olive aria-pressed:text-white">{o.size}</button>)}
              </div>
            </div>
            <button type="button" disabled={!available} className="min-h-12 w-full rounded-md bg-olive text-white disabled:opacity-50"
              onClick={() => { setSize(draft); dialog.current?.close(); }}> {draft ? `Use size ${draft}` : "Choose a size"}</button>
          </> : <button type="button" className="min-h-12 w-full rounded-md bg-olive text-white" onClick={() => dialog.current?.close()}>Back to product</button>}
        </footer>
      </div>
    </dialog>
  </GuideContext.Provider>;
}
