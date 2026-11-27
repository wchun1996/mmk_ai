import "server-only";
import { z } from "zod";
import {
  searchProducts,
  getProduct,
  getCategorySummary,
  getShippingFees,
  displayCategory,
  type Product,
} from "./catalog";

export type ProductCard = Pick<
  Product,
  "id" | "name" | "sku" | "price" | "normalPrice" | "image" | "url" | "whatsappUrl" | "enquireOnly"
> & { category: string };

const toCard = (p: Product): ProductCard => ({
  id: p.id,
  name: p.name,
  sku: p.sku,
  category: displayCategory(p.category),
  price: p.price,
  normalPrice: p.normalPrice,
  image: p.image,
  url: p.url,
  whatsappUrl: p.whatsappUrl,
  enquireOnly: p.enquireOnly,
});

// What the model sees for each product (no image URLs, to save tokens).
const forModel = (p: Product, withDescription = false) => ({
  id: p.id,
  name: p.name,
  sku: p.sku,
  category: displayCategory(p.category),
  subCategory: p.subCategory || undefined,
  price: p.price == null ? "Price on request" : `RM${p.price.toFixed(2)}`,
  normalPrice: p.normalPrice ? `RM${p.normalPrice.toFixed(2)}` : undefined,
  weightKg: p.weightKg ?? undefined,
  buyOnline: !p.enquireOnly,
  url: p.url,
  whatsappEnquiryUrl: p.whatsappUrl,
  shopeeUrl: p.shopeeUrl ?? undefined,
  tiktokUrl: p.tiktokUrl ?? undefined,
  ...(withDescription ? { description: p.description } : {}),
});

/** Provider-neutral tool: a Zod schema (sent to the model as JSON Schema) plus a run function. */
export type ChatTool = {
  name: string;
  description: string;
  inputSchema: z.ZodObject;
  run: (input: never) => Promise<string>;
};
const defineTool = <S extends z.ZodObject>(t: {
  name: string;
  description: string;
  inputSchema: S;
  run: (input: z.infer<S>) => Promise<string>;
}): ChatTool => t as ChatTool;

export type ToolEvent =
  | { type: "status"; tool: string }
  | { type: "products"; items: ProductCard[] };

/** Builds the per-request tool set. `emit` pushes UI events (status, product cards) to the client stream. */
export function buildTools(emit: (e: ToolEvent) => void): ChatTool[] {
  const search = defineTool({
    name: "search_products",
    description:
      "Search the MMK Industries product catalogue (welding machines, power tools, generators, air compressors, accessories, industrial machinery, Karcher home improvement, promotions). " +
      "Use it whenever the customer asks about products, availability, prices, brands or recommendations. " +
      "Matching products are shown to the customer as cards automatically, so do not repeat every field in your reply.",
    inputSchema: z.object({
      query: z
        .string()
        .describe("Keywords in English, e.g. 'mig welding 200A', 'riland', 'karcher pressure washer'. Translate Malay or Chinese terms to English (e.g. 焊机 → welding machine, 发电机 → generator)."),
      category: z
        .string()
        .optional()
        .describe(
          "Optional exact category or subcategory: Welding Machines, Accessories, Power Tools, Generator, Air Compressors, Industrial Machinery, Home Improvements, Promotions, MIG, ARC, TIG, Plasma Cutter, Amaxx, Dong Cheng, Karcher",
        ),
      max_price_rm: z.number().positive().optional().describe("Optional budget ceiling in RM"),
    }),
    run: async ({ query, category, max_price_rm }) => {
      emit({ type: "status", tool: "search_products" });
      let results = await searchProducts({ query, category, maxPrice: max_price_rm });
      // Fall back to the category alone when the keywords are too specific.
      if (!results.length && category) results = await searchProducts({ category, maxPrice: max_price_rm });
      if (results.length) emit({ type: "products", items: results.map(toCard) });
      return JSON.stringify({ count: results.length, products: results.map((p) => forModel(p)) });
    },
  });

  const details = defineTool({
    name: "get_product_details",
    description: "Get the full description and specifications of one product by its id or SKU (from search_products results).",
    inputSchema: z.object({ id_or_sku: z.string().min(1) }),
    run: async ({ id_or_sku }) => {
      emit({ type: "status", tool: "get_product_details" });
      const p = await getProduct(id_or_sku);
      if (!p) return JSON.stringify({ error: "Product not found" });
      emit({ type: "products", items: [toCard(p)] });
      return JSON.stringify(forModel(p, true));
    },
  });

  const categories = defineTool({
    name: "list_categories",
    description: "List the product categories currently in the catalogue with product counts.",
    inputSchema: z.object({}),
    run: async () => {
      emit({ type: "status", tool: "list_categories" });
      return JSON.stringify(await getCategorySummary());
    },
  });

  const shipping = defineTool({
    name: "estimate_shipping",
    description:
      "Estimate the delivery fee for an order. Fees are charged by total weight: a first-kg rate plus a rate per additional kg (rounded up), " +
      "with separate rates for West Malaysia and East Malaysia (Sabah, Sarawak, Labuan). Call with no weight to get just the rate card.",
    inputSchema: z.object({
      total_weight_kg: z.number().positive().optional(),
      region: z.enum(["west", "east"]).optional().describe("west = Peninsular Malaysia, east = Sabah/Sarawak/Labuan"),
    }),
    run: async ({ total_weight_kg, region }) => {
      emit({ type: "status", tool: "estimate_shipping" });
      const fees = await getShippingFees();
      const calc = (r: { firstKg: number; additionalKg: number }, w: number) =>
        w <= 1 ? r.firstKg : r.firstKg + (Math.ceil(w) - 1) * r.additionalKg;
      const out: Record<string, unknown> = { rates: fees, currency: "RM" };
      if (total_weight_kg) {
        if (!region || region === "west") out.westMalaysiaFee = calc(fees.westMalaysia, total_weight_kg);
        if (!region || region === "east") out.eastMalaysiaFee = calc(fees.eastMalaysia, total_weight_kg);
      }
      return JSON.stringify(out);
    },
  });

  return [search, details, categories, shipping];
}
