"use client";

import { useState } from "react";
import type { ProductCard } from "@/lib/tools";
import { STRINGS, type Lang } from "./strings";

const rm = (n: number) => `RM${n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const INITIAL = 3;

export default function ProductCards({ items, lang }: { items: ProductCard[]; lang: Lang }) {
  const t = STRINGS[lang];
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, INITIAL);
  const hidden = items.length - shown.length;

  return (
    <div className="space-y-2">
      {shown.map((p) => {
        const discount = p.price && p.normalPrice ? Math.round((1 - p.price / p.normalPrice) * 100) : 0;
        return (
          <div key={p.id} className="flex overflow-hidden border border-gray-300 bg-white shadow-sm transition-shadow hover:shadow-md">
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="relative block w-24 shrink-0 border-r border-gray-200 bg-gray-100 sm:w-28"
            >
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-contain p-1.5" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs font-bold text-gray-400">MMK</div>
              )}
              {discount > 0 && (
                <span className="absolute top-0 left-0 bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">-{discount}%</span>
              )}
            </a>
            <div className="flex min-w-0 flex-1 flex-col p-2.5">
              <p className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">{p.category}</p>
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 line-clamp-2 text-[13px] leading-snug font-bold text-primary hover:underline"
              >
                {p.name}
              </a>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                {p.price ? (
                  <>
                    <span className="text-[15px] font-bold text-primary">{rm(p.price)}</span>
                    {p.normalPrice && <span className="text-[11px] text-gray-400 line-through">{rm(p.normalPrice)}</span>}
                  </>
                ) : (
                  <span className="text-[13px] font-semibold text-gray-600">{t.priceOnRequest}</span>
                )}
              </div>
              <div className="mt-auto flex gap-1.5 pt-2">
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-7 flex-1 items-center justify-center rounded-sm bg-primary text-[11px] font-bold tracking-wider text-white uppercase transition-colors hover:bg-primary-hover"
                >
                  {t.view}
                </a>
                {p.enquireOnly && (
                  <a
                    href={p.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-7 flex-1 items-center justify-center rounded-sm bg-green-500 text-[11px] font-bold tracking-wider text-white uppercase transition-colors hover:bg-green-600"
                  >
                    {t.enquire}
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {hidden > 0 && (
        <button
          onClick={() => setExpanded(true)}
          className="w-full border border-dashed border-gray-400 bg-white/70 py-2 text-[11px] font-bold tracking-wider text-primary uppercase transition-colors hover:border-accent hover:bg-amber-50"
        >
          {t.showMore.replace("{n}", String(hidden))}
        </button>
      )}
    </div>
  );
}
