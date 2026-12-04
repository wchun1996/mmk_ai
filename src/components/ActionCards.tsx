"use client";

import { STRINGS, type Lang } from "./strings";

export type Action = "whatsapp" | "visit";

const WHATSAPP_NUMBER = "60167387329";
const ADDRESS_LINES = ["No 2, Medan Bendahara 1,", "31650 Ipoh, Perak"];
const GOOGLE_MAPS = "https://www.google.com/maps/place/MMK+Industries+Sdn+Bhd/@4.5853593,101.0796532,17z";
const WAZE = "https://waze.com/ul?ll=4.5853593,101.0796532&navigate=yes";

const MARKER_RE = /\[\[(whatsapp|visit)\]\]/gi;

/**
 * Splits the model's reply into display text and action buttons.
 * Primary signal: [[whatsapp]] / [[visit]] markers the prompt asks for.
 * Fallback: links in the text, in case a marker was forgotten.
 */
export function extractActions(content: string): { text: string; actions: Action[] } {
  const found = new Set<Action>();
  for (const m of content.matchAll(MARKER_RE)) found.add(m[1].toLowerCase() as Action);

  let text = content.replace(MARKER_RE, "");
  // Hide a marker that is still streaming in, e.g. a trailing "[[wha".
  text = text.replace(/\[\[?[a-z]*$/i, "").trimEnd();

  if (/wa\.me\//i.test(text)) found.add("whatsapp");
  if (/google\.[a-z.]+\/maps|waze\.com/i.test(text)) found.add("visit");

  // Order: address card first, then WhatsApp.
  const actions = (["visit", "whatsapp"] as const).filter((a) => found.has(a));
  return { text, actions };
}

export default function ActionCards({ actions, lang }: { actions: Action[]; lang: Lang }) {
  const t = STRINGS[lang];
  if (!actions.length) return null;

  return (
    <div className="space-y-2">
      {actions.includes("visit") && (
        <div className="overflow-hidden border border-gray-300 bg-white shadow-sm">
          <div className="flex gap-3 border-l-4 border-primary p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-primary text-accent">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">{t.visitTitle}</p>
              <p className="mt-0.5 text-[13px] leading-snug font-bold text-primary">MMK Industries Sdn Bhd</p>
              <p className="text-[13px] leading-snug text-gray-700">
                {ADDRESS_LINES[0]}
                <br />
                {ADDRESS_LINES[1]}
              </p>
              <p className="mt-1 text-[11px] text-gray-500">{t.hours}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 border-t border-gray-200 bg-gray-50 p-2">
            <a
              href={GOOGLE_MAPS}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-8 items-center justify-center gap-1.5 rounded-sm bg-primary text-[11px] font-bold tracking-wider text-white uppercase transition-colors hover:bg-primary-hover"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
              </svg>
              {t.googleMaps}
            </a>
            <a
              href={WAZE}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-8 items-center justify-center gap-1.5 rounded-sm bg-[#33ccff] text-[11px] font-bold tracking-wider text-navy-900 uppercase transition-colors hover:brightness-95"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 3C7 3 3 6.6 3 11c0 2 .8 3.8 2.1 5.2-.2.9-.8 1.8-1.6 2.3 1.6.3 3.1-.2 4.2-1 1.3.5 2.8.8 4.3.8 5 0 9-3.6 9-8S17 3 12 3zm-3 7.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm6 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2zM12 15a3.5 3.5 0 0 1-3-1.6h6A3.5 3.5 0 0 1 12 15z" />
              </svg>
              {t.waze}
            </a>
          </div>
        </div>
      )}

      {actions.includes("whatsapp") && (
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t.whatsappPrefill)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-sm bg-green-500 p-2.5 text-white shadow-sm transition-colors hover:bg-green-600"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-white/20">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.1.1.6-.1 1.2z" />
            </svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold tracking-wide uppercase">{t.whatsappCta}</span>
            <span className="block text-[11px] text-green-50">+60 16-738 7329 · {t.whatsappSub}</span>
          </span>
          <span className="text-lg leading-none" aria-hidden>
            ›
          </span>
        </a>
      )}
    </div>
  );
}
