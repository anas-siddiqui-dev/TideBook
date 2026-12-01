export const OPENROUTER_MODEL = "openrouter/free";

const OPENROUTER_CHAT_COMPLETIONS_URL =
  "https://openrouter.ai/api/v1/chat/completions";

export interface AgentToolDeclaration {
  name: string;
  description: string;
  parameters: object;
}

export interface AgentToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface AgentToolResult {
  call: AgentToolCall;
  output: unknown;
}

export interface AgentProviderResponse {
  text: string;
  toolCalls: AgentToolCall[];
}

export interface AgentProviderClient {
  model: string;
  next(tools: AgentToolDeclaration[]): Promise<AgentProviderResponse>;
  appendToolResults(results: AgentToolResult[]): void;
  history(): unknown[];
}

interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

interface ParsedOpenRouterToolCall extends AgentToolCall {
  id: string;
}

type OpenRouterMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: OpenRouterToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getOpenRouterApiKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key || key.includes("your-openrouter-api-key")) return null;
  return key;
}

export function toOpenRouterTools(
  declarations: AgentToolDeclaration[]
): Array<{
  type: "function";
  function: AgentToolDeclaration;
}> {
  return declarations.map((declaration) => ({
    type: "function",
    function: declaration,
  }));
}

export class OpenRouterAgentClient implements AgentProviderClient {
  readonly model = OPENROUTER_MODEL;
  private readonly messages: OpenRouterMessage[];

  constructor(
    private readonly apiKey: string,
    systemPrompt: string,
    userMessage: string,
    private readonly fetcher: typeof fetch = fetch
  ) {
    this.messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ];
  }

  async next(tools: AgentToolDeclaration[]): Promise<AgentProviderResponse> {
    const response = await this.fetcher(OPENROUTER_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: this.messages,
        tools: toOpenRouterTools(tools),
        tool_choice: "auto",
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenRouter API returned ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.choices)) {
      throw new Error("OpenRouter returned an invalid response");
    }

    const choice = payload.choices[0];
    if (!isRecord(choice) || !isRecord(choice.message)) {
      throw new Error("OpenRouter returned no assistant message");
    }

    const message = choice.message;
    const text =
      typeof message.content === "string"
        ? message.content
        : message.content === null
          ? ""
          : "";
    const calls = this.parseToolCalls(message.tool_calls);
    const assistantMessage: OpenRouterMessage = {
      role: "assistant",
      content: text || null,
      ...(calls.length > 0
        ? {
            tool_calls: calls.map((call) => {
              if (!call.id) {
                throw new Error("OpenRouter tool call is missing its ID");
              }
              return {
                id: call.id,
                type: "function" as const,
                function: {
                  name: call.name,
                  arguments: JSON.stringify(call.args),
                },
              };
            }),
          }
        : {}),
    };
    this.messages.push(assistantMessage);

    return { text, toolCalls: calls };
  }

  appendToolResults(results: AgentToolResult[]): void {
    for (const { call, output } of results) {
      if (!call.id) {
        throw new Error("OpenRouter tool call is missing its ID");
      }
      this.messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(output),
      });
    }
  }

  history(): unknown[] {
    return [...this.messages];
  }

  private parseToolCalls(value: unknown): ParsedOpenRouterToolCall[] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      throw new Error("OpenRouter returned invalid tool calls");
    }

    return value.map((rawCall) => {
      if (!isRecord(rawCall) || typeof rawCall.id !== "string") {
        throw new Error("OpenRouter returned an invalid tool call");
      }
      if (!isRecord(rawCall.function) || typeof rawCall.function.name !== "string") {
        throw new Error("OpenRouter returned an invalid function call");
      }

      let parsedArgs: unknown;
      try {
        parsedArgs =
          typeof rawCall.function.arguments === "string"
            ? JSON.parse(rawCall.function.arguments)
            : rawCall.function.arguments;
      } catch {
        throw new Error("OpenRouter returned invalid tool arguments");
      }

      if (!isRecord(parsedArgs)) {
        throw new Error("OpenRouter returned invalid tool arguments");
      }

      return {
        id: rawCall.id,
        name: rawCall.function.name,
        args: parsedArgs,
      };
    });
  }
}
