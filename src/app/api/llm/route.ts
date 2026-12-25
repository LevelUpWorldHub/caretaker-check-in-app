import { HttpStatusError, isRetryable, withResilience } from "@/lib/resilience";
import { RouterUrlError } from "@/lib/router-guard";
import { assertRouterUrlResolved } from "@/lib/router-guard-server";
import { sanitizeModelTools, type ToolSpec } from "@/lib/sanitize";

export const dynamic = "force-dynamic";

type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };

async function routerFrom(header: string | null): Promise<string> {
  // The server's own router comes from the environment and is trusted. A visitor router must be allowlisted and DNS-verified.
  if (!header) return (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, "");
  return (await assertRouterUrlResolved(header)).toString().replace(/\/$/, "");
}

function modelFrom(header: string | null, fallback: string): string {
  if (!header) return fallback;
  if (!/^[A-Za-z0-9._:/-]{1,80}$/.test(header)) return fallback;
  return header;
}

function parseCompletion(payload: unknown): { content: string; toolCalls: ToolCall[] } {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const choices = Array.isArray(record.choices) ? record.choices : [];
  const first = choices[0] && typeof choices[0] === "object" ? (choices[0] as Record<string, unknown>) : {};
  const message = first.message && typeof first.message === "object" ? (first.message as Record<string, unknown>) : {};
  const content = typeof message.content === "string" ? message.content : "";
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const toolCalls: ToolCall[] = [];
  for (const call of rawCalls) {
    if (!call || typeof call !== "object") continue;
    const row = call as { id?: unknown; function?: { name?: unknown; arguments?: unknown } };
    const name = row.function?.name;
    if (typeof name !== "string") continue;
    let args: Record<string, unknown> = {};
    if (typeof row.function?.arguments === "string") {
      try {
        const parsed = JSON.parse(row.function.arguments) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
      } catch {
        args = {};
      }
    }
    toolCalls.push({ id: typeof row.id === "string" ? row.id : `call_${toolCalls.length + 1}`, name, arguments: args });
  }
  return { content, toolCalls };
}

export async function POST(request: Request) {
  const byok = request.headers.get("authorization");
  const siteKey = process.env.XAI_API_KEY;
  const usingVisitor = Boolean(byok);
  const apiKey = usingVisitor ? byok : siteKey ? `Bearer ${siteKey}` : "";
  if (!apiKey) {
    return Response.json(
      { error: "model_unavailable", message: "Add your own key on the Companion page to use a model. Grounded mode works without one." },
      { status: 503 },
    );
  }

  let router: string;
  try {
    router = await routerFrom(usingVisitor ? request.headers.get("x-router-base") : null);
  } catch (error) {
    const code = error instanceof RouterUrlError ? error.code : "router_invalid";
    const message = error instanceof RouterUrlError ? error.message : "The router URL was rejected.";
    return Response.json({ error: "bad_router", code, message }, { status: 400 });
  }
  const model = modelFrom(
    usingVisitor ? request.headers.get("x-model") : null,
    process.env.XAI_MODEL || "grok-4.7",
  );

  let body: { messages?: unknown; tools?: ToolSpec[] };
  try {
    body = (await request.json()) as { messages?: unknown; tools?: ToolSpec[] };
  } catch {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  if (!Array.isArray(body.messages)) {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const tools = sanitizeModelTools(Array.isArray(body.tools) ? body.tools : []);
  const payload: Record<string, unknown> = {
    model,
    temperature: 0.2,
    messages: body.messages,
  };
  if (tools.length) payload.tools = tools;

  try {
    const { value } = await withResilience(
      async (signal) => {
        const response = await fetch(`${router}/chat/completions`, {
          method: "POST",
          redirect: "manual",
          headers: {
            Authorization: apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal,
        });
        // Redirects are never followed, and the upstream body is never passed back to the caller.
        if (!response.ok) throw new HttpStatusError(response.status);
        return response.json();
      },
      { timeoutMs: 25_000, retries: 1, retryOn: isRetryable, backoffMs: () => 400 },
    );
    return Response.json(parseCompletion(value));
  } catch (error) {
    const status = error instanceof HttpStatusError ? error.status : 0;
    console.error("llm proxy failed", status || "network");
    // Pass a router refusal (a 4xx such as a rejected key, which xAI answers with 400) back as a 4xx.
    // Only timeouts, rate limits, payment problems, and router or network failures are 5xx.
    const refused = status >= 400 && status < 500 && ![402, 408, 429].includes(status);
    const clientStatus = status === 401 || status === 403 ? 401 : refused ? 400 : 502;
    return Response.json(
      {
        error: "model_unavailable",
        message:
          clientStatus === 401 || refused
            ? "The key was rejected. Check it, or switch to grounded mode."
            : "The model didn't answer. Grounded mode can still read the page.",
      },
      { status: clientStatus },
    );
  }
}
