// ============================================================================
// src/lib/agents/tools/booking-tools.ts
// Tool definitions + implementations for the Booking Assistant Agent.
// Consequential write actions (create booking) require explicit user confirmation.
// ============================================================================
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createGuidedBooking } from "@/lib/services/booking.service";
import { getListingDetailByIdOrSlug } from "@/lib/services/listing.service";
import { searchListings } from "@/lib/services/matching.service";
import type { LocalSearchArea } from "@/lib/services/customer-location.service";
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
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear", "all"],
            },
            guests: { type: "number" as const, description: "Required guest capacity" },
            max_price: { type: "number" as const, description: "Max numeric listing price per stated unit" },
            currency: { type: "string" as const, description: "ISO 4217 currency required with max_price" },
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
              enum: ["boat", "beach_hut", "jet_ski", "coastal_gear"],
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
  localArea: LocalSearchArea | null;
}

export async function runBookingTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: BookingToolContext
): Promise<{ result: unknown; error?: string; requiresConfirmation?: boolean }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { result: null, error: "Database not configured" };
  if (!ctx.localArea) return { result: null, error: "Set your current local area before using booking tools." };

  try {
    switch (toolName) {
      case "search_available_listings": {
        const maxPrice = args.max_price === undefined ? undefined : Number(args.max_price);
        const requestedGuests = args.guests === undefined ? undefined : Number(args.guests);
        if (
          requestedGuests !== undefined &&
          (!Number.isInteger(requestedGuests) || requestedGuests < 1 || requestedGuests > 100)
        ) {
          return { result: null, error: "Guest capacity must be between 1 and 100." };
        }
        if (
          maxPrice !== undefined &&
          (!Number.isFinite(maxPrice) ||
            maxPrice < 0 ||
            typeof args.currency !== "string" ||
            !/^[A-Za-z]{3}$/.test(args.currency))
        ) {
          return { result: null, error: "Use a non-negative maximum price and its ISO currency code." };
        }
        const category =
          args.category && ["boat", "beach_hut", "jet_ski", "coastal_gear"].includes(String(args.category))
            ? String(args.category) as "boat" | "beach_hut" | "jet_ski" | "coastal_gear"
            : "all";
        const nearby = await searchListings({
          localArea: ctx.localArea,
          query: typeof args.query === "string" ? args.query.trim().slice(0, 100) : undefined,
          destinationId: typeof args.destination_id === "string" ? args.destination_id : undefined,
          category,
          guests: requestedGuests,
          maxPrice,
          currency: typeof args.currency === "string" ? args.currency : undefined,
          pageSize: 24,
        });
        if (nearby.error) return { result: null, error: nearby.error };
        if (!nearby.configured) return { result: null, error: "Database not configured." };
        const rows = nearby.items.slice(0, 6);
        return {
          result: {
            listings: rows,
            count: rows.length,
          },
        };
      }

      case "check_listing_availability": {
        const tripDate = String(args.trip_date ?? "");
        const parsedTripDate = new Date(`${tripDate}T00:00:00.000Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(tripDate) ||
          !Number.isFinite(parsedTripDate.getTime()) ||
          parsedTripDate.toISOString().slice(0, 10) !== tripDate
        ) {
          return { result: null, error: "Use a real trip date in YYYY-MM-DD format." };
        }
        const detail = await getListingDetailByIdOrSlug(String(args.listing_id), ctx.localArea);
        if (!detail.listing) return { result: null, error: "Listing not found in your local area." };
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
        const detail = await getListingDetailByIdOrSlug(String(args.listing_id), ctx.localArea);
        if (!detail.listing) return { result: null, error: "Listing not found in your local area." };
        return { result: detail.listing };
      }

      case "get_safety_for_booking": {
        const nearby = await searchListings({
          localArea: ctx.localArea,
          destinationId: String(args.destination_id),
          category: String(args.category) as "boat" | "beach_hut" | "jet_ski" | "coastal_gear",
          pageSize: 24,
        });
        if (nearby.error) return { result: null, error: nearby.error };

        return {
          result: nearby.items.length
            ? nearby.items.map((listing) => ({
                listing_id: listing.id,
                title: listing.title,
                safety: listing.safety,
              }))
            : {
            status: "UNAVAILABLE",
            explanation: "No matching listing is available in your local area; no distant status was retrieved.",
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
          input,
          ctx.localArea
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
