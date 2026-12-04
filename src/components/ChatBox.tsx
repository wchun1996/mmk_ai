"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { ProductCard } from "@/lib/tools";
import ProductCards from "./ProductCards";
import ActionCards, { extractActions, type Action } from "./ActionCards";
import { LANGS, STRINGS, type Lang } from "./strings";

type Msg = { id: string; role: "user" | "assistant"; content: string; products?: ProductCard[]; error?: boolean };

const WHATSAPP = "https://wa.me/60167387329";
const STORAGE_KEY = "mmk-chat-v1";
const uid = () => Math.random().toString(36).slice(2);

const loadSaved = (): { lang?: Lang; messages?: Msg[] } => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
};

export default function ChatBox({
  initialLang = "en",
  onClose,
  className = "",
}: {
  initialLang?: Lang;
  onClose?: () => void;
  className?: string;
}) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const t = STRINGS[lang];

  // Restore the conversation for this browser tab.
  useEffect(() => {
    const saved = loadSaved();
    if (saved.messages?.length) setMessages(saved.messages);
    if (saved.lang) setLang(saved.lang);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, messages: messages.slice(-40) }));
    } catch {
      /* storage unavailable */
    }
  }, [lang, messages]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Grow the textarea with its content (up to max-h).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim().slice(0, 2000);
      if (!content || busy) return;
      setInput("");
      const user: Msg = { id: uid(), role: "user", content };
      const botId = uid();
      const history = [...messages.filter((m) => !m.error && m.content), user];
      setMessages([...history, { id: botId, role: "assistant", content: "" }]);
      setBusy(true);
      setStatus(t.thinking);

      const patch = (fn: (m: Msg) => Msg) => setMessages((all) => all.map((m) => (m.id === botId ? fn(m) : m)));
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang, messages: history.slice(-30).map(({ role, content }) => ({ role, content })) }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Request failed");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const ev = JSON.parse(line);
            if (ev.type === "text") {
              setStatus(null);
              patch((m) => ({ ...m, content: m.content + ev.text }));
            } else if (ev.type === "status") {
              setStatus(
                ev.tool === "estimate_shipping"
                  ? t.checkingShipping
                  : ev.tool === "get_product_details"
                    ? t.checkingProduct
                    : t.searching,
              );
            } else if (ev.type === "products") {
              patch((m) => {
                const seen = new Map((m.products ?? []).map((p) => [p.id, p]));
                for (const p of ev.items as ProductCard[]) seen.set(p.id, p);
                return { ...m, products: [...seen.values()].slice(0, 8) };
              });
            } else if (ev.type === "error") {
              patch((m) => ({ ...m, content: (m.content ? m.content + "\n\n" : "") + ev.message, error: true }));
            }
          }
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          patch((m) => ({ ...m, content: (e as Error).message || "Something went wrong.", error: true }));
        }
      } finally {
        setBusy(false);
        setStatus(null);
        abortRef.current = null;
        inputRef.current?.focus();
      }
    },
    [busy, lang, messages, t],
  );

  const reset = () => {
    abortRef.current?.abort();
    setMessages([]);
  };

  const showSuggestions = messages.length === 0;

  return (
    <div className={`flex h-full min-h-0 flex-col bg-white ${className}`}>
      {/* Header: dark navy steel plate with amber edge */}
      <header className="steel-plate relative shrink-0 border-b-4 border-accent text-white">
        <div className="flex items-center gap-3 px-4 pt-3 pb-2.5">
          <div className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="MMK Industries"
              className="h-11 w-11 rounded-sm bg-white object-cover ring-2 ring-accent"
            />
            <span className="absolute -right-1 -bottom-1 h-3.5 w-3.5 rounded-full border-2 border-navy-900 bg-green-400" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] leading-tight font-bold tracking-wider uppercase">MMK Industries</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-semibold tracking-widest text-accent uppercase">
              <BoltIcon className="h-3 w-3 shrink-0" />
              {t.title}
            </p>
          </div>
          <IconButton onClick={reset} label={t.newChat}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v6h6M20 20v-6h-6M5.5 15a7 7 0 0 0 12.4 2M18.5 9A7 7 0 0 0 6.1 7"
            />
          </IconButton>
          {onClose && (
            <IconButton onClick={onClose} label={t.close}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </IconButton>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 px-4 pb-2.5">
          <p className="truncate text-[11px] text-blue-100/80">{t.subtitle}</p>
          <div
            className="flex shrink-0 border border-white/25 text-[11px] font-bold"
            role="group"
            aria-label="Language"
          >
            {LANGS.map(({ code, label }) => (
              <button
                key={code}
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`px-2.5 py-1 tracking-wide transition-colors ${
                  lang === code ? "bg-accent text-navy-900" : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Messages */}
      <div ref={listRef} className="workshop-bg min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
        <Bubble role="assistant" content={t.greeting} />

        {messages.map((m) =>
          m.role === "user" ? (
            <Bubble key={m.id} role="user" content={m.content} />
          ) : (
            <AssistantMessage key={m.id} m={m} lang={lang} />
          ),
        )}

        {status && (
          <div className="flex items-center gap-2">
            <MaxAvatar />
            <div className="flex flex-1 items-center gap-2.5 border-l-4 border-accent bg-white px-3 py-2 shadow-sm">
              <span className="flex gap-1">
                <span className="typing-dot h-1.5 w-1.5 bg-accent" />
                <span className="typing-dot h-1.5 w-1.5 bg-accent" />
                <span className="typing-dot h-1.5 w-1.5 bg-accent" />
              </span>
              <span className="text-[11px] font-semibold tracking-wider text-gray-600 uppercase">{status}</span>
            </div>
          </div>
        )}

        {showSuggestions && (
          <div className="grid grid-cols-1 gap-2 pt-1 pl-10 sm:grid-cols-2">
            {t.suggestions.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="group flex items-center justify-between gap-2 border border-gray-300 border-l-4 border-l-primary bg-white px-3 py-2.5 text-left text-[13px] font-semibold text-primary transition-colors hover:border-l-accent hover:bg-amber-50"
              >
                <span>{s}</span>
                <span className="text-accent transition-transform group-hover:translate-x-0.5">›</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t-2 border-gray-200 bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-sm border-2 border-gray-300 bg-gray-50 px-3 py-2 text-base leading-6 text-gray-900 placeholder:text-gray-400 focus:border-primary focus:bg-white focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label={t.send}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-accent text-navy-900 shadow-[0_3px_0_var(--color-accent-dark)] transition-all hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_var(--color-accent-dark)] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
            </svg>
          </button>
        </form>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="text-[10px] leading-tight text-gray-400">{t.disclaimer}</p>
          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            className="flex shrink-0 items-center gap-1.5 rounded-sm bg-green-500 px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-white uppercase transition-colors hover:bg-green-600"
          >
            <WhatsAppIcon className="h-3.5 w-3.5" />
            {t.whatsapp}
          </a>
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ m, lang }: { m: Msg; lang: Lang }) {
  const { text, actions } = extractActions(m.content);
  // Errors always offer the WhatsApp handover.
  const shown: Action[] = m.error && !actions.includes("whatsapp") ? [...actions, "whatsapp"] : actions;
  return (
    <div className="space-y-2.5">
      {text && <Bubble role="assistant" content={text} error={m.error} />}
      {m.products?.length ? (
        <div className="pl-10">
          <ProductCards items={m.products} lang={lang} />
        </div>
      ) : null}
      {shown.length ? (
        <div className="pl-10">
          <ActionCards actions={shown} lang={lang} />
        </div>
      ) : null}
    </div>
  );
}

function Bubble({ role, content, error }: { role: "user" | "assistant"; content: string; error?: boolean }) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-sm bg-primary px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-white shadow-sm">
          {content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start justify-start gap-2">
      <MaxAvatar />
      <div
        className={`chat-md max-w-[85%] border-l-4 px-3.5 py-2.5 text-[15px] leading-relaxed shadow-sm ${
          error ? "border-red-500 bg-red-50 text-red-800" : "border-accent bg-white text-gray-800"
        }`}
      >
        <ReactMarkdown
          components={{
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ),
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    </div>
  );
}

function MaxAvatar() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/max-avatar-sm.jpg"
      alt="Max"
      width={32}
      height={32}
      className="mt-0.5 h-8 w-8 shrink-0 rounded-sm bg-white object-cover shadow-sm ring-2 ring-accent"
    />
  );
}

function IconButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="rounded-sm p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        {children}
      </svg>
    </button>
  );
}

function BoltIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </svg>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.1.1.6-.1 1.2z" />
    </svg>
  );
}
