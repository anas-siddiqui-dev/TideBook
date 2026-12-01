import { describe, expect, it } from "vitest";
import {
  OpenRouterAgentClient,
  OPENROUTER_MODEL,
  toOpenRouterTools,
  type AgentToolDeclaration,
} from "@/lib/agents/openrouter-client";

const tool: AgentToolDeclaration = {
  name: "search_destinations",
  description: "Search coastal destinations.",
  parameters: {
    type: "object",
    properties: { query: { type: "string" } },
    required: ["query"],
  },
};

describe("OpenRouter agent client", () => {
  it("converts agent declarations to OpenRouter function tools", () => {
    expect(toOpenRouterTools([tool])).toEqual([
      { type: "function", function: tool },
    ]);
  });

  it("sends tool calls and appends tool results using the returned call ID", async () => {
    const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const responses = [
      {
        choices: [
          {
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "call-1",
                  type: "function",
                  function: {
                    name: "search_destinations",
                    arguments: '{"query":"Karachi"}',
                  },
                },
              ],
            },
          },
        ],
      },
      {
        choices: [{ message: { role: "assistant", content: "Found destinations." } }],
      },
    ];

    const fetcher: typeof fetch = async (input, init) => {
      requests.push({ input, init });
      return new Response(JSON.stringify(responses.shift()), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const client = new OpenRouterAgentClient(
      "test-key",
      "Use verified data.",
      "Find a coastal destination.",
      fetcher
    );

    const first = await client.next([tool]);
    const firstCall = first.toolCalls[0];
    if (!firstCall) throw new Error("Expected an OpenRouter function call");
    expect(first.toolCalls).toEqual([
      {
        id: "call-1",
        name: "search_destinations",
        args: { query: "Karachi" },
      },
    ]);
    client.appendToolResults([
      { call: firstCall, output: { destinations: [] } },
    ]);

    const second = await client.next([tool]);
    expect(second.text).toBe("Found destinations.");
    expect(second.toolCalls).toEqual([]);
    expect(client.model).toBe(OPENROUTER_MODEL);
    expect(requests).toHaveLength(2);
    const initialRequest = requests[0];
    const followUpRequest = requests[1];
    if (!initialRequest || !followUpRequest) {
      throw new Error("Expected two OpenRouter requests");
    }
    expect(new Headers(initialRequest.init?.headers).get("authorization")).toBe(
      "Bearer test-key"
    );
    expect(String(initialRequest.input)).toBe(
      "https://openrouter.ai/api/v1/chat/completions"
    );

    const secondBody = JSON.parse(String(followUpRequest.init?.body));
    expect(secondBody.messages).toContainEqual({
      role: "tool",
      tool_call_id: "call-1",
      content: JSON.stringify({ destinations: [] }),
    });
  });

  it("rejects malformed function arguments", async () => {
    const fetcher: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                tool_calls: [
                  {
                    id: "call-1",
                    function: { name: "search_destinations", arguments: "not-json" },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    const client = new OpenRouterAgentClient(
      "test-key",
      "System",
      "User",
      fetcher
    );

    await expect(client.next([tool])).rejects.toThrow(
      "OpenRouter returned invalid tool arguments"
    );
  });
});
