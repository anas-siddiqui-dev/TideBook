"use client";

import { useState } from "react";

type AgentType = "travel_planner" | "safety_intelligence" | "booking_assistant";

export function AgentConsole() {
  const [agentType, setAgentType] = useState<AgentType>("travel_planner");
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const [response, setResponse] = useState("");
  const [toolCalls, setToolCalls] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listingId, setListingId] = useState("");
  const [tripDate, setTripDate] = useState("");
  const [guestCount, setGuestCount] = useState("2");
  const [requestType, setRequestType] = useState<"booking" | "enquiry">("booking");
  const [pendingActionId, setPendingActionId] = useState("");

  async function createConfirmation() {
    if (!listingId || !tripDate) {
      setError("Enter the listing ID and trip date before confirmation.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/agents/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          tripDate,
          guestCount: Number(guestCount),
          requestType,
        }),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || "Could not create confirmation");
      setPendingActionId(data.pendingActionId);
      setConfirmation(true);
      setResponse(`Server confirmation created: ${data.summary}\nExpires: ${data.expiresAt}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create confirmation");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!message.trim()) return;
    setBusy(true);
    setError("");
    setResponse("");
    setToolCalls([]);
    try {
      const result = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentType,
          message: message.trim(),
          confirmationGranted: agentType === "booking_assistant" ? confirmation : false,
          pendingActionId: agentType === "booking_assistant" ? pendingActionId : undefined,
        }),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || data.details || "Agent request failed");
      setResponse(data.response || "");
      setToolCalls(Array.isArray(data.toolCalls) ? data.toolCalls : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
      <aside className="space-y-2 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
        {[
          ["travel_planner", "Travel Planner"],
          ["safety_intelligence", "Safety Intelligence"],
          ["booking_assistant", "Booking Assistant"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setAgentType(value as AgentType);
              setResponse("");
              setError("");
              setToolCalls([]);
            }}
            className={`w-full rounded-2xl px-4 py-3 text-left text-sm font-semibold ${
              agentType === value ? "bg-[#0A2540] text-white" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </aside>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={4}
          placeholder={
            agentType === "travel_planner"
              ? "Plan a 3-day family coastal trip on a budget..."
              : agentType === "safety_intelligence"
                ? "Is it safe to take a boat from Karachi tomorrow?"
                : "Find a boat for 4 guests on 2026-12-05..."
          }
          className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900 outline-none focus:border-teal-600"
        />

        {agentType === "booking_assistant" && (
          <div className="mt-3 grid gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2">
            <input
              value={listingId}
              onChange={(event) => setListingId(event.target.value)}
              placeholder="Listing UUID"
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={tripDate}
              onChange={(event) => setTripDate(event.target.value)}
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              value={guestCount}
              onChange={(event) => setGuestCount(event.target.value)}
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
              aria-label="Guest count"
            />
            <select
              value={requestType}
              onChange={(event) => setRequestType(event.target.value as "booking" | "enquiry")}
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
            >
              <option value="booking">Booking request</option>
              <option value="enquiry">Enquiry</option>
            </select>
            <button
              type="button"
              onClick={createConfirmation}
              disabled={busy}
              className="sm:col-span-2 h-9 rounded-xl border border-amber-300 bg-white text-xs font-bold text-amber-950"
            >
              Create server-side confirmation
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={submit}
          disabled={busy || !message.trim()}
          className="mt-4 h-11 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "Agent working..." : "Send to agent"}
        </button>

        {error && (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        )}
        {response && (
          <div className="mt-5 whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
            {response}
          </div>
        )}
        {toolCalls.length > 0 && (
          <details className="mt-4 rounded-2xl border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-800">
              Tool call evidence ({toolCalls.length})
            </summary>
            <pre className="mt-3 overflow-x-auto text-xs text-slate-600">
              {JSON.stringify(toolCalls, null, 2)}
            </pre>
          </details>
        )}
      </section>
    </div>
  );
}
