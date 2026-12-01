import { AgentConsole } from "@/components/agents/AgentConsole";

export const metadata = {
  title: "TideBook AI Agents",
};

export default function AgentsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 lg:px-8">
      <div className="mb-6">
        <span className="inline-flex rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          Google Gemini · Server-side tools
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-slate-950">
          Agents of Change
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Ask TideBook to plan a trip, explain sea conditions, or prepare a booking. Consequential booking actions require explicit confirmation.
        </p>
      </div>
      <AgentConsole />
    </div>
  );
}
