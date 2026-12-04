import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import {
  checkRateLimit,
  getAgentIpRateLimitKey,
} from "@/lib/rate-limit";
import { agentRequestSchema } from "@/lib/validators/agent";
import { AGENT_MODEL } from "@/lib/agents/gemini-client";
import {
  travelPlannerToolDeclarations,
} from "@/lib/agents/tools/travel-planner-tools";
import { runTravelPlannerTool } from "@/lib/agents/tools/local-travel-planner-tools";
import {
  safetyAgentToolDeclarations,
} from "@/lib/agents/tools/safety-tools";
import { runSafetyTool } from "@/lib/agents/tools/local-safety-tools";
import {
  bookingAgentToolDeclarations,
  runBookingTool,
} from "@/lib/agents/tools/booking-tools";
import {
  createAgentSession,
  finalizeSession,
  logToolCall,
} from "@/lib/agents/agent-logger";
import {
  getOpenRouterApiKey,
  OpenRouterAgentClient,
  type AgentProviderClient,
  type AgentProviderResponse,
  type AgentToolCall,
  type AgentToolDeclaration,
  type AgentToolResult,
} from "@/lib/agents/openrouter-client";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

type AgentType = "travel_planner" | "safety_intelligence" | "booking_assistant";

const MAX_AGENT_REQUEST_BYTES = 32 * 1024;
const AGENT_REQUEST_USER_LIMIT = 20;
const AGENT_REQUEST_IP_LIMIT = 40;
const AGENT_REQUEST_WINDOW_MS = 60_000;
const AGENT_REQUEST_CONTENT_TYPE = "application/json";

type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: string };

function validateJsonHeaders(request: Request): JsonBodyResult | null {
  const contentType = request.headers.get("content-type");
  const [mediaType, ...parameters] = (contentType ?? "").split(";");
  if (mediaType?.trim().toLowerCase() !== AGENT_REQUEST_CONTENT_TYPE) {
    return { ok: false, status: 400, error: "Content-Type must be application/json." };
  }
  for (const parameter of parameters) {
    const [name, ...values] = parameter.split("=");
    if (
      name?.trim().toLowerCase() !== "charset" ||
      values.join("=").trim().replace(/^"|"$/g, "").toLowerCase() !== "utf-8"
    ) {
      return { ok: false, status: 400, error: "Invalid request content type." };
    }
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength.trim())) {
      return { ok: false, status: 400, error: "Invalid Content-Length." };
    }
    if (Number(contentLength) > MAX_AGENT_REQUEST_BYTES) {
      return { ok: false, status: 413, error: "Request body exceeds the 32 KB limit." };
    }
  }
  return null;
}

async function readJsonBody(request: Request): Promise<JsonBodyResult> {
  if (!request.body) {
    return { ok: false, status: 400, error: "A JSON request body is required." };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_AGENT_REQUEST_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // The request may already have been cancelled by the runtime.
        }
        return { ok: false, status: 413, error: "Request body exceeds the 32 KB limit." };
      }
      chunks.push(value);
    }
  } catch {
    try {
      await reader.cancel();
    } catch {
      // The request may already have been cancelled by the runtime.
    }
    return { ok: false, status: 400, error: "Could not read the request body." };
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request." };
  }
}

function rateLimitedResponse(message: string, resetAt: number) {
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

const SYSTEM_PROMPTS: Record<AgentType, string> = {
  travel_planner:
    "You are TideBook's Travel Planning Agent. Use actual TideBook tools before recommending destinations or listings. Explain every recommendation. Never claim live availability or safety without tool evidence.",
  safety_intelligence:
    "You are TideBook's Safety Intelligence Agent. Use the provided tools to retrieve weather, safety status, rules, and history. Return GO, CAUTION, NO-GO, or UNAVAILABLE. Show source, timestamp, evidence, and confidence. Never fabricate live information or present unverified data as official.",
  booking_assistant:
    "You are TideBook's Booking Assistant. Use tools to search actual listings and check availability. Before confirm_and_create_booking, summarize listing, date, guests, price, safety status, and cancellation/approval terms. A server-side pending action and matching pendingActionId are mandatory for consequential actions.",
};

function declarationsFor(type: AgentType): AgentToolDeclaration[] {
  const tools =
    type === "travel_planner"
      ? travelPlannerToolDeclarations
      : type === "safety_intelligence"
        ? safetyAgentToolDeclarations
        : bookingAgentToolDeclarations;
  const toolGroup = tools[0];
  if (!toolGroup) {
    throw new Error(`No tool declarations configured for ${type}`);
  }
  return toolGroup.functionDeclarations.map((declaration) => ({
    name: declaration.name,
    description: declaration.description,
    parameters: declaration.parameters,
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class GeminiAgentClient implements AgentProviderClient {
  readonly model = AGENT_MODEL;
  private readonly contents: Array<Record<string, unknown>>;

  constructor(
    private readonly apiKey: string,
    private readonly systemPrompt: string,
    userMessage: string
  ) {
    this.contents = [{ role: "user", parts: [{ text: userMessage }] }];
  }

  async next(tools: AgentToolDeclaration[]): Promise<AgentProviderResponse> {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: this.systemPrompt }],
          },
          contents: this.contents,
          tools: [{ functionDeclarations: tools }],
          toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini API returned ${response.status}`);
    }

    const payload: unknown = await response.json();
    const candidates =
      isRecord(payload) && Array.isArray(payload.candidates)
        ? payload.candidates
        : [];
    const candidate = candidates[0];
    if (
      !isRecord(candidate) ||
      !isRecord(candidate.content) ||
      !Array.isArray(candidate.content.parts)
    ) {
      throw new Error("Gemini returned no assistant response");
    }
    const parts = candidate.content.parts;

    const toolCalls = parts.flatMap((part): AgentToolCall[] => {
      if (!isRecord(part) || !isRecord(part.functionCall)) return [];
      if (typeof part.functionCall.name !== "string") {
        throw new Error("Gemini returned an invalid function call");
      }
      return [
        {
          name: part.functionCall.name,
          args: isRecord(part.functionCall.args) ? part.functionCall.args : {},
        },
      ];
    });
    const text = parts
      .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n");

    if (toolCalls.length > 0) {
      this.contents.push({ role: "model", parts });
    }

    return { text, toolCalls };
  }

  appendToolResults(results: AgentToolResult[]): void {
    this.contents.push({
      role: "function",
      parts: results.map(({ call, output }) => ({
        functionResponse: {
          name: call.name,
          response: isRecord(output) ? output : { result: output },
        },
      })),
    });
  }

  history(): unknown[] {
    return [...this.contents];
  }
}

async function handlePost(request: Request) {
  const headerError = validateJsonHeaders(request);
  if (headerError?.ok === false) {
    return NextResponse.json({ error: headerError.error }, { status: headerError.status });
  }

  const ipLimit = checkRateLimit(
    getAgentIpRateLimitKey(request),
    AGENT_REQUEST_IP_LIMIT,
    AGENT_REQUEST_WINDOW_MS
  );
  if (!ipLimit.allowed) {
    return rateLimitedResponse(
      "Too many agent requests from this network. Try again shortly.",
      ipLimit.resetAt
    );
  }

  const bodyResult = await readJsonBody(request);
  if (bodyResult.ok === false) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  const validation = agentRequestSchema.safeParse(bodyResult.value);
  if (!validation.success) {
    return NextResponse.json({ error: "Invalid agent request." }, { status: 400 });
  }

  const { agentType, message, pendingActionId } = validation.data;
  const confirmationGranted = validation.data.confirmationGranted === true;
  const auth = await getCurrentAuthContext();
  const localArea = getCustomerSearchArea(request.headers);
  if (!localArea) {
    return NextResponse.json(
      { error: "Set your current local area before using TideBook agents. Worldwide marketplace results are disabled." },
      { status: 428 }
    );
  }
  if (agentType === "booking_assistant" && !auth) {
    return NextResponse.json(
      { error: "Sign in before using the Booking Assistant" },
      { status: 401 }
    );
  }

  if (auth) {
    const userLimit = checkRateLimit(
      `agent-user:agents:${auth.userId}`,
      AGENT_REQUEST_USER_LIMIT,
      AGENT_REQUEST_WINDOW_MS
    );
    if (!userLimit.allowed) {
      return rateLimitedResponse("Too many agent requests. Try again shortly.", userLimit.resetAt);
    }
  }

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const openRouterApiKey = getOpenRouterApiKey();
  if (!geminiApiKey && !openRouterApiKey) {
    const sessionId = await createAgentSession({
      userId: auth?.userId,
      agentType,
      model: "deterministic-fallback",
    });
    let fallback: unknown;
    if (agentType === "travel_planner") {
      const result = await runTravelPlannerTool("search_destinations", {
        query: message,
        featured_only: false,
      }, localArea);
      fallback = result.result;
    } else if (agentType === "safety_intelligence") {
      const result = await runSafetyTool("get_all_destinations", {}, localArea);
      fallback = {
        status: "UNAVAILABLE",
        explanation:
          "AI providers are unavailable, so I did not generate an AI risk grade. Tool data is shown only when retrieved.",
        data: result.result,
        source: "TideBook database",
        retrievedAt: new Date().toISOString(),
        confidence: 0,
      };
    } else {
      fallback = await runBookingTool(
        "search_available_listings",
        {},
        {
          userId: auth?.userId ?? "",
          userEmail: auth?.email ?? "",
          userName: auth?.profile.full_name ?? "",
          confirmationGranted: false,
          pendingActionId: undefined,
          localArea,
        }
      );
    }

    if (sessionId) await finalizeSession(sessionId, "completed", "Deterministic fallback response");
    return NextResponse.json({
      agentType,
      response:
        "AI service unavailable. I used available TideBook data only and made no live or verified claim.",
      fallback,
      toolCalls: [],
      sessionId,
      aiConfigured: false,
      provider: null,
    });
  }

  let activeProvider: "gemini" | "openrouter";
  const declarations = declarationsFor(agentType);
  let client: AgentProviderClient;
  if (geminiApiKey) {
    activeProvider = "gemini";
    client = new GeminiAgentClient(
      geminiApiKey,
      SYSTEM_PROMPTS[agentType],
      message
    );
  } else if (openRouterApiKey) {
    activeProvider = "openrouter";
    client = new OpenRouterAgentClient(
      openRouterApiKey,
      SYSTEM_PROMPTS[agentType],
      message
    );
  } else {
    throw new Error("No AI provider is configured");
  }
  let sessionId: string | null = null;
  const toolCalls: Array<{ name: string; input: unknown; output: unknown; success: boolean }> = [];

  try {
    for (let turn = 0; turn < 8; turn++) {
      let completion: AgentProviderResponse;
      try {
        completion = await client.next(declarations);
      } catch (error) {
        if (
          activeProvider !== "gemini" ||
          !openRouterApiKey ||
          toolCalls.length > 0
        ) {
          throw error;
        }

        activeProvider = "openrouter";
        client = new OpenRouterAgentClient(
          openRouterApiKey,
          SYSTEM_PROMPTS[agentType],
          message
        );
        completion = await client.next(declarations);
      }

      if (!sessionId) {
        sessionId = await createAgentSession({
          userId: auth?.userId,
          agentType,
          model: client.model,
        });
      }

      if (completion.toolCalls.length === 0) {
        const text = completion.text;
        if (sessionId) {
          await finalizeSession(
            sessionId,
            "completed",
            text.slice(0, 500),
            undefined,
            undefined,
            client.history()
          );
        }
        return NextResponse.json({
          agentType,
          response: text || "I could not produce a response.",
          toolCalls,
          sessionId,
          aiConfigured: true,
          provider: activeProvider,
          model: client.model,
        });
      }

      const results: AgentToolResult[] = [];
      for (const call of completion.toolCalls) {
        const started = Date.now();
        let output: unknown;
        let success = true;
        let errorMessage: string | undefined;

        try {
          if (agentType === "travel_planner") {
            const result = await runTravelPlannerTool(call.name, call.args, localArea);
            output = result.error ? { error: result.error } : result.result;
            if (result.error) {
              success = false;
              errorMessage = result.error;
            }
          } else if (agentType === "safety_intelligence") {
            const result = await runSafetyTool(call.name, call.args, localArea);
            output = result.error ? { error: result.error } : result.result;
            if (result.error) {
              success = false;
              errorMessage = result.error;
            }
          } else {
            const result = await runBookingTool(call.name, call.args, {
              userId: auth?.userId ?? "",
              userEmail: auth?.email ?? "",
              userName: auth?.profile.full_name ?? "",
              confirmationGranted,
              pendingActionId,
              localArea,
            });
            output = result.error ? { error: result.error } : result.result;
            if (result.error) {
              success = false;
              errorMessage = result.error;
            }
          }
        } catch (error) {
          success = false;
          errorMessage = error instanceof Error ? error.message : "Tool execution failed";
          output = { error: errorMessage };
        }

        const durationMs = Date.now() - started;
        toolCalls.push({ name: call.name, input: call.args, output, success });
        results.push({ call, output });
        if (sessionId) {
          await logToolCall(
            sessionId,
            call.name,
            call.args,
            output,
            success,
            errorMessage,
            durationMs
          );
        }
      }

      client.appendToolResults(results);
    }

    throw new Error("Agent exceeded the tool-calling turn limit");
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Agent execution failed";
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error("Agent provider request failed", { errorType, message: messageText });
    if (sessionId) await finalizeSession(sessionId, "error", messageText);
    return NextResponse.json(
      { error: "The agent could not complete this request." },
      { status: 502 }
    );
  }
}

export async function POST(request: Request) {
  try {
    return await handlePost(request);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error("Agent route failed", { errorType });
    return NextResponse.json(
      { error: "The agent could not complete this request." },
      { status: 500 }
    );
  }
}
