import EmbedChat from "./EmbedChat";

// Loaded inside the iframe that /widget.js adds to the storefront.
export default async function EmbedPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return (
    <main className="h-dvh">
      <EmbedChat lang={lang?.startsWith("ms") ? "ms" : lang?.startsWith("zh") ? "zh" : "en"} />
    </main>
  );
}
