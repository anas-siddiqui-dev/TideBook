// ============================================================================
// src/lib/agents/gemini-client.ts
// Singleton Gemini client — server-side only, never imported by client bundles.
// ============================================================================
import { GoogleGenAI } from "@google/genai";

let _client: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!_client) {
    _client = new GoogleGenAI({ apiKey });
  }
  return _client;
}

export const AGENT_MODEL = "gemini-2.0-flash";
export const AGENT_MODEL_THINKING = "gemini-2.5-flash-preview-05-20";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}
