// ============================================================================
// src/lib/agents/agent-logger.ts
// Persists agent sessions and tool call logs to Supabase.
// Always uses the service-role admin client — never the user-scoped client.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type AgentType = "travel_planner" | "safety_intelligence" | "booking_assistant";

export interface SessionMeta {
  userId?: string;
  agentType: AgentType;
  model: string;
  contextSnapshot?: Record<string, unknown>;
}

/** Create a new agent session row. Returns the session ID. */
export async function createAgentSession(meta: SessionMeta): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const { data, error } = await admin
    .from("agent_sessions")
    .insert({
      user_id: meta.userId ?? null,
      agent_type: meta.agentType,
      model_used: meta.model,
      context_snapshot: meta.contextSnapshot ?? {},
    })
    .select("id")
    .single();

  if (error) {
    console.error("[agent-logger] createAgentSession error:", error.message);
    return null;
  }

  return data?.id ?? null;
}

/** Append a tool call to the log. */
export async function logToolCall(
  sessionId: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  toolOutput: unknown,
  success: boolean,
  errorMessage?: string,
  durationMs?: number
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  const { error } = await admin.from("agent_tool_calls").insert({
    session_id: sessionId,
    tool_name: toolName,
    tool_input: toolInput,
    tool_output: toolOutput as Record<string, unknown>,
    success,
    error_message: errorMessage ?? null,
    duration_ms: durationMs ?? null,
  });

  if (error) {
    console.error("[agent-logger] logToolCall error:", error.message);
  }
}

/** Update session at completion. */
export async function finalizeSession(
  sessionId: string,
  status: "completed" | "error" | "abandoned",
  summary?: string,
  inputTokens?: number,
  outputTokens?: number,
  history?: unknown[]
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  const { error } = await admin
    .from("agent_sessions")
    .update({
      status,
      summary: summary ?? null,
      total_input_tokens: inputTokens ?? 0,
      total_output_tokens: outputTokens ?? 0,
      conversation_history: history ?? [],
      ended_at: new Date().toISOString(),
    })
    .eq("id", sessionId);

  if (error) {
    console.error("[agent-logger] finalizeSession error:", error.message);
  }
}
