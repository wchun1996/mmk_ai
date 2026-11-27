import OpenAI from "openai";
import { z } from "zod";
import { SYSTEM_PROMPT } from "@/lib/prompt";
import { buildTools, type ChatTool, type ToolEvent } from "@/lib/tools";
import { rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// OpenAI GPT via the Responses API (recommended for reasoning models with function calling).
// Created lazily so builds don't need the key.
let _client: OpenAI | null = null;
const getClient = () => (_client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY }));
const MODEL = process.env.OPENAI_MODEL || "gpt-6-luna";
const EFFORT = (process.env.OPENAI_REASONING_EFFORT || "low") as OpenAI.ReasoningEffort;
const MAX_TOOL_ROUNDS = 6;
const LANG_NAMES = { en: "English", ms: "Bahasa Malaysia", zh: "Chinese (Simplified)" } as const;

const Body = z.object({
  lang: z.enum(["en", "ms", "zh"]).default("en"),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .min(1)
    .max(40)
    .refine(
      (m) => m.length > 0 && m[0].role === "user" && m[m.length - 1].role === "user",
      "Conversation must start and end with a user message",
    ),
});

// Events streamed to the browser as newline-delimited JSON.
export type ChatEvent = ToolEvent | { type: "text"; text: string } | { type: "done" } | { type: "error"; message: string };

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!rateLimit(ip)) {
    return Response.json({ error: "Too many messages. Please wait a few minutes." }, { status: 429 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { lang, messages } = parsed.data;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (e: ChatEvent) => {
        if (closed) return; // visitor closed the chat mid-reply
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          closed = true;
        }
      };
      try {
        await runChat(lang, messages, send, req.signal);
        send({ type: "done" });
      } catch (err) {
        if (req.signal.aborted) return;
        console.error("chat error", err);
        const message =
          err instanceof OpenAI.RateLimitError
            ? "The assistant is busy right now. Please try again in a moment."
            : "Sorry, something went wrong. Please try again or WhatsApp us at +60 16-738 7329.";
        send({ type: "error", message });
      } finally {
        if (!closed) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const toOpenAITool = (t: ChatTool): OpenAI.Responses.FunctionTool => {
  const parameters = z.toJSONSchema(t.inputSchema) as Record<string, unknown>;
  delete parameters.$schema;
  // strict: false because some tool fields are optional; inputs are validated with Zod in runTool.
  return { type: "function", name: t.name, description: t.description, parameters, strict: false };
};

async function runTool(tools: ChatTool[], name: string, rawArgs: string): Promise<string> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return JSON.stringify({ error: `Unknown tool ${name}` });
  let args: unknown;
  try {
    args = rawArgs.trim() ? JSON.parse(rawArgs) : {};
  } catch {
    return JSON.stringify({ error: "Tool arguments were not valid JSON" });
  }
  const input = tool.inputSchema.safeParse(args);
  if (!input.success) return JSON.stringify({ error: "Invalid tool arguments", issues: input.error.issues });
  try {
    return await tool.run(input.data as never);
  } catch (err) {
    console.error(`tool ${name} failed`, err);
    return JSON.stringify({ error: "Tool failed, the catalogue may be temporarily unavailable" });
  }
}

const FALLBACK_TEXT =
  "Sorry, I can't help with that here. Please contact our team on WhatsApp: https://wa.me/60167387329";

async function runChat(
  lang: "en" | "ms" | "zh",
  history: { role: "user" | "assistant"; content: string }[],
  send: (e: ChatEvent) => void,
  signal: AbortSignal,
) {
  const tools = buildTools(send);
  const toolDefs = tools.map(toOpenAITool);

  const input: OpenAI.Responses.ResponseInputItem[] = [
    {
      role: "developer",
      content: `Website language currently selected by the customer: ${LANG_NAMES[lang]}.`,
    },
    ...history.map((m) => ({ role: m.role, content: m.content })),
  ];

  let sentText = false;
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const stream = await getClient().responses.create(
      {
        model: MODEL,
        // Static instructions come first so OpenAI's automatic prompt caching can reuse them.
        instructions: SYSTEM_PROMPT,
        input,
        tools: toolDefs,
        // After the last allowed round, force a plain answer.
        tool_choice: round === MAX_TOOL_ROUNDS ? "none" : "auto",
        reasoning: { effort: EFFORT },
        max_output_tokens: 4000,
        // Nothing stored at OpenAI; reasoning state is passed back encrypted between tool rounds.
        store: false,
        include: ["reasoning.encrypted_content"],
        stream: true,
      },
      { signal },
    );

    let final: OpenAI.Responses.Response | null = null;
    const calls: OpenAI.Responses.ResponseFunctionToolCall[] = [];
    let roundText = false;

    for await (const ev of stream) {
      switch (ev.type) {
        case "response.output_text.delta":
          send({ type: "text", text: ev.delta });
          roundText = sentText = true;
          break;
        case "response.output_item.done":
          if (ev.item.type === "function_call") calls.push(ev.item);
          break;
        case "response.completed":
        case "response.incomplete":
          final = ev.response;
          break;
        case "response.failed":
          throw new Error(ev.response.error?.message || "Response failed");
        case "error":
          throw new Error(ev.message);
      }
    }

    if (!calls.length || !final) {
      if (!sentText) send({ type: "text", text: FALLBACK_TEXT });
      return;
    }

    // Echo the model's output (reasoning + function calls) back, then the tool results.
    input.push(...(final.output as OpenAI.Responses.ResponseInputItem[]));
    const results = await Promise.all(calls.map((c) => runTool(tools, c.name, c.arguments)));
    calls.forEach((c, i) => input.push({ type: "function_call_output", call_id: c.call_id, output: results[i] }));

    if (roundText) send({ type: "text", text: "\n\n" });
  }
}
