// ============================================================================
// src/lib/agents/tools/booking-tools.ts
// Tool definitions + implementations for the Booking Assistant Agent.
// Consequential write actions (create booking) require explicit user confirmation.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createGuidedBooking } from "@/lib/services/booking.service";
import type { CreateBookingInput } from "@/lib/validators/booking";

export const bookingAgentToolDeclarations = [
  {
    functionDeclarations: [
      {
        name: "search_available_listings",
        description:
          "Search for available listings matching the customer's requirements. Returns listing IDs, titles, pricing, capacity, and current safety status.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: { type: "string" as const, description: "Destination UUID to search within" },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski", "all"],
            },
            guests: { type: "number" as const, description: "Required guest capacity" },
            max_price: { type: "number" as const, description: "Max price per unit in GBP" },
            query: { type: "string" as const, description: "Free text search" },
          },
          required: [],
        },
      },
      {
        name: "check_listing_availability",
        description:
          "Check whether a specific listing is available on a given date. Returns whether the date is blocked and the reason if so.",
        parameters: {
          type: "object" as const,
          properties: {
            listing_id: { type: "string" as const, description: "Listing UUID" },
            trip_date: { type: "string" as const, description: "Date in YYYY-MM-DD format" },
          },
          required: ["listing_id", "trip_date"],
        },
      },
      {
        name: "get_listing_detail",
        description:
          "Fetch full details of a listing including pricing, vendor, and safety status.",
        parameters: {
          type: "object" as const,
          properties: {
            listing_id: { type: "string" as const },
          },
          required: ["listing_id"],
        },
      },
      {
        name: "get_safety_for_booking",
        description:
          "Get the current safety status for the listing's destination and category before confirming a booking.",
        parameters: {
          type: "object" as const,
          properties: {
            destination_id: { type: "string" as const },
            category: {
              type: "string" as const,
              enum: ["boat", "beach_hut", "jet_ski"],
            },
          },
          required: ["destination_id", "category"],
        },
      },
      {
        name: "confirm_and_create_booking",
        description:
          "Create a booking after the user has explicitly confirmed all details. Only call this tool when the user has seen a summary and said YES or confirmed. This action is irreversible once submitted.",
        parameters: {
          type: "object" as const,
          properties: {
            listing_id: { type: "string" as const, description: "Listing UUID" },
            trip_date: { type: "string" as const, description: "Date YYYY-MM-DD" },
            guest_count: { type: "number" as const, description: "Number of guests" },
            request_type: {
              type: "string" as const,
              enum: ["booking", "enquiry"],
              description: "booking = firm request; enquiry = ask operator for more info",
            },
            customer_notes: { type: "string" as const, description: "Optional notes to operator" },
            safety_acknowledged: {
              type: "boolean" as const,
              description: "Whether the user acknowledged the safety status",
            },
          },
          required: ["listing_id", "trip_date", "guest_count", "request_type", "safety_acknowledged"],
        },
      },
    ],
  },
];

export interface BookingToolContext {
  userId: string;
  userEmail: string;
  userName: string;
  confirmationGranted: boolean;
  pendingActionId?: string;
}

export async function runBookingTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: BookingToolContext
): Promise<{ result: unknown; error?: string; requiresConfirmation?: boolean }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { result: null, error: "Database not configured" };

  try {
    switch (toolName) {
      case "search_available_listings": {
        let q = admin
          .from("listings")
          .select(
            "id, title, category, price_per_unit, pricing_unit, capacity, description, destination_id, vendor_id, destination:destinations(name, region), vendor:vendors(business_name)"
          )
          .eq("approval_status", "approved")
          .eq("is_available", true)
          .limit(6);

        if (args.destination_id) q = q.eq("destination_id", String(args.destination_id));
        if (args.category && args.category !== "all") q = q.eq("category", String(args.category));
        if (args.guests) q = q.gte("capacity", Number(args.guests));
        if (args.max_price) q = q.lte("price_per_unit", Number(args.max_price));
        if (args.query) q = q.or(`title.ilike.%${args.query}%,description.ilike.%${args.query}%`);

        const { data, error } = await q;
        if (error) return { result: null, error: error.message };
        return { result: { listings: data ?? [], count: data?.length ?? 0 } };
      }

      case "check_listing_availability": {
        const { data: blocked } = await admin
          .from("listing_availability")
          .select("blocked_date, reason")
          .eq("listing_id", String(args.listing_id))
          .eq("blocked_date", String(args.trip_date))
          .maybeSingle();

        return {
          result: {
            listing_id: args.listing_id,
            trip_date: args.trip_date,
            is_available: !blocked,
            block_reason: blocked?.reason ?? null,
          },
        };
      }

      case "get_listing_detail": {
        const { data, error } = await admin
          .from("listings")
          .select("*, destination:destinations(*), vendor:vendors(business_name, contact_email, status)")
          .eq("id", String(args.listing_id))
          .maybeSingle();

        if (error) return { result: null, error: error.message };
        if (!data) return { result: null, error: "Listing not found" };
        return { result: data };
      }

      case "get_safety_for_booking": {
        const { data } = await admin
          .from("current_safety_statuses")
          .select("status, explanation, recommended_action, wind_knots, wave_meters, is_live_verified, source_name, created_at")
          .eq("destination_id", String(args.destination_id))
          .eq("category", String(args.category))
          .maybeSingle();

        return {
          result: data ?? {
            status: "UNAVAILABLE",
            explanation: "No live safety data available.",
            is_live_verified: false,
          },
        };
      }

      case "confirm_and_create_booking": {
        if (!ctx.confirmationGranted || !ctx.pendingActionId) {
          return {
            result: {
              status: "CONFIRMATION_REQUIRED",
              message:
                "Before I create this booking, the server requires a valid pending action confirmation.",
            },
            requiresConfirmation: true,
          };
        }

        const { data: pendingAction } = await admin
          .from("agent_pending_actions")
          .select("id, user_id, action_type, payload, status, expires_at")
          .eq("id", ctx.pendingActionId)
          .eq("user_id", ctx.userId)
          .maybeSingle();

        if (
          !pendingAction ||
          pendingAction.status !== "pending_confirmation" ||
          new Date(pendingAction.expires_at).getTime() <= Date.now()
        ) {
          return {
            result: {
              status: "CONFIRMATION_REQUIRED",
              message: "The confirmation expired or does not belong to this user.",
            },
            requiresConfirmation: true,
          };
        }

        const pendingPayload = pendingAction.payload as Record<string, unknown>;
        if (
          String(pendingPayload.listing_id) !== String(args.listing_id) ||
          String(pendingPayload.trip_date) !== String(args.trip_date) ||
          Number(pendingPayload.guest_count) !== Number(args.guest_count) ||
          String(pendingPayload.request_type) !== String(args.request_type)
        ) {
          return {
            result: {
              status: "CONFIRMATION_MISMATCH",
              message: "The requested action does not match the server-confirmed details.",
            },
            requiresConfirmation: true,
          };
        }

        const input: CreateBookingInput = {
          listing_id: String(args.listing_id),
          trip_date: String(args.trip_date),
          guest_count: Number(args.guest_count),
          request_type: String(args.request_type) as "booking" | "enquiry",
          customer_notes: args.customer_notes ? String(args.customer_notes) : undefined,
          safety_acknowledged: Boolean(args.safety_acknowledged),
        };

        const result = await createGuidedBooking(
          ctx.userId,
          ctx.userEmail,
          ctx.userName,
          input
        );

        if (!result.ok) {
          return { result: null, error: result.error };
        }

        await admin
          .from("agent_pending_actions")
          .update({
            status: "executed",
            executed_booking_id: result.booking?.id ?? null,
            confirmed_at: new Date().toISOString(),
          })
          .eq("id", ctx.pendingActionId);

        return {
          result: {
            success: true,
            booking_id: result.booking?.id,
            reference_code: result.booking?.reference_code,
            status: result.booking?.status,
            message: `Booking submitted successfully. Reference: ${result.booking?.reference_code}. The operator will respond within 24 hours.`,
          },
        };
      }

      default:
        return { result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
