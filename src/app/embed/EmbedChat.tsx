"use client";

import ChatBox from "@/components/ChatBox";
import type { Lang } from "@/components/strings";

export default function EmbedChat({ lang }: { lang: Lang }) {
  return <ChatBox initialLang={lang} onClose={() => window.parent.postMessage({ type: "mmk-chat:close" }, "*")} />;
}
