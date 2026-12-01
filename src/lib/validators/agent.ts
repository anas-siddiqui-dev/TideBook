import { z } from "zod";

export const agentRequestSchema = z
  .object({
    agentType: z.enum(["travel_planner", "safety_intelligence", "booking_assistant"]),
    message: z.string().trim().min(1, "Message is required").max(8_000),
    pendingActionId: z.string().uuid().optional(),
    confirmationGranted: z.boolean().optional(),
  })
  .strict()
  .refine(
    (request) => request.confirmationGranted !== true || Boolean(request.pendingActionId),
    { message: "A pending action is required for confirmation." }
  );
