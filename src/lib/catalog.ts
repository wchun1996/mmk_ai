import "server-only";
import { initializeApp, getApps } from "firebase/app";
import { getFirestore, collection, getDocs, doc, getDoc } from "firebase/firestore";

// Reads the same public Firestore data the storefront reads (products, shipping fees).
// Only read operations are used here; no admin credentials are needed.
const app =
  getApps()[0] ??
  initializeApp({
    apiKey: process.env.FIREBASE_API_KEY,
    projectId: process.env.FIREBASE_PROJECT_ID ?? "mmk-industries",
    appId: process.env.FIREBASE_APP_ID,
  });
const db = getFirestore(app);

export const STORE_URL = (process.env.STORE_URL ?? "https://www.mmkind.com.my").replace(/\/$/, "");
export const WHATSAPP_NUMBER = "60167387329";

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  subCategory: string;
  price: number | null; // selling price; null = price on request
  normalPrice: number | null; // original price when discounted
  weightKg: number | null;
  description: string;
  image: string | null;
  enquireOnly: boolean;
  url: string;
  whatsappUrl: string;
  shopeeUrl: string | null;
  tiktokUrl: string | null;
};

const parsePrice = (v: unknown): number | null => {
  if (v === "" || v == null) return null;
  const n = parseFloat(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const enquiryLink = (name: string, sku: string, url: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `*[Website Enquiry - mmkind.com.my]*\nHi, I would like to enquire about ${name} (SKU: ${sku || "-"}).\n\nProduct link: ${url}`,
  )}`;

function toProduct(id: string, d: Record<string, unknown>): Product {
  const name = String(d.name ?? "").trim();
  const sku = String(d.sku ?? "").trim();
  const url = `${STORE_URL}/products/${id}`;
  const price = parsePrice(d.price) ?? parsePrice(d.normalPrice);
  const normal = parsePrice(d.normalPrice);
  return {
    id,
    name,
    sku,
    category: String(d.category ?? ""),
    subCategory: String(d.subCategory ?? ""),
    price,
    normalPrice: normal && price && normal > price ? normal : null,
    weightKg: parsePrice(d.weight),
    description: String(d.description ?? "").slice(0, 1500),
    image: typeof d.image === "string" && d.image ? d.image : null,
    enquireOnly: price == null || d.enquireEnabled === true,
    url,
    whatsappUrl: enquiryLink(name, sku, url),
    shopeeUrl: typeof d.shopeeUrl === "string" && d.shopeeUrl ? d.shopeeUrl : null,
    tiktokUrl: typeof d.tiktokUrl === "string" && d.tiktokUrl ? d.tiktokUrl : null,
  };
}

// Small catalogue: load it all and cache in memory for a few minutes.
const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; products: Product[] } | null = null;

export async function getCatalog(): Promise<Product[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.products;
  const snap = await getDocs(collection(db, "products"));
  const products = snap.docs
    .filter((s) => s.data().status !== "disable")
    .map((s) => toProduct(s.id, s.data()))
    .filter((p) => p.name);
  cache = { at: Date.now(), products };
  return products;
}

// Customers see the "Others" category as "Promotions".
export const displayCategory = (c: string) => (c === "Others" ? "Promotions" : c);

export async function searchProducts(opts: {
  query?: string;
  category?: string;
  maxPrice?: number;
  limit?: number;
}): Promise<Product[]> {
  const all = await getCatalog();
  const terms = (opts.query ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 1);
  const cat = opts.category?.toLowerCase();

  const scored = all
    .filter((p) => {
      if (cat) {
        const pc = p.category.toLowerCase();
        const dc = displayCategory(p.category).toLowerCase();
        if (pc !== cat && dc !== cat && p.subCategory.toLowerCase() !== cat) return false;
      }
      if (opts.maxPrice != null && (p.price == null || p.price > opts.maxPrice)) return false;
      return true;
    })
    .map((p) => {
      if (!terms.length) return { p, score: 1 };
      const name = p.name.toLowerCase();
      const meta = `${p.sku} ${p.category} ${p.subCategory}`.toLowerCase();
      const desc = p.description.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (name.includes(t)) score += 5;
        if (meta.includes(t)) score += 3;
        if (desc.includes(t)) score += 1;
      }
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, opts.limit ?? 6).map((x) => x.p);
}

export async function getProduct(idOrSku: string): Promise<Product | null> {
  const all = await getCatalog();
  const key = idOrSku.trim().toLowerCase();
  return all.find((p) => p.id.toLowerCase() === key || p.sku.toLowerCase() === key) ?? null;
}

export async function getCategorySummary() {
  const all = await getCatalog();
  const counts = new Map<string, number>();
  for (const p of all) {
    const label = displayCategory(p.category) + (p.subCategory ? ` / ${p.subCategory}` : "");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].sort().map(([category, count]) => ({ category, count }));
}

export type ShippingFees = {
  westMalaysia: { firstKg: number; additionalKg: number };
  eastMalaysia: { firstKg: number; additionalKg: number };
};
const DEFAULT_FEES: ShippingFees = {
  westMalaysia: { firstKg: 10, additionalKg: 3 },
  eastMalaysia: { firstKg: 10, additionalKg: 12 },
};

export async function getShippingFees(): Promise<ShippingFees> {
  try {
    const snap = await getDoc(doc(db, "settings", "shippingFees"));
    const d = snap.data() ?? {};
    return {
      westMalaysia: {
        firstKg: Number(d.westMalaysia?.firstKg ?? DEFAULT_FEES.westMalaysia.firstKg),
        additionalKg: Number(d.westMalaysia?.additionalKg ?? DEFAULT_FEES.westMalaysia.additionalKg),
      },
      eastMalaysia: {
        firstKg: Number(d.eastMalaysia?.firstKg ?? DEFAULT_FEES.eastMalaysia.firstKg),
        additionalKg: Number(d.eastMalaysia?.additionalKg ?? DEFAULT_FEES.eastMalaysia.additionalKg),
      },
    };
  } catch {
    return DEFAULT_FEES;
  }
}
