import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/database";

export interface SendNotificationInput {
  recipientId: string;
  type: NotificationItem["type"];
  title: string;
  body: string;
  actionUrl?: string;
  sendEmail?: boolean;
  recipientEmail?: string;
}

/**
 * Persists an in-app notification in PostgreSQL and, only when RESEND_API_KEY
 * is configured and explicitly requested, sends an email via Resend.
 */
export async function dispatchNotification(
  input: SendNotificationInput
): Promise<{ ok: boolean; emailStatus: NotificationItem["email_status"] }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { ok: false, emailStatus: "unconfigured" };
  }

  let emailStatus: NotificationItem["email_status"] = "not_sent";

  if (input.sendEmail) {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail = process.env.NOTIFICATION_FROM_EMAIL?.trim();
    if (!resendKey || !fromEmail || !input.recipientEmail) {
      emailStatus = "unconfigured";
    } else {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [input.recipientEmail],
            subject: `TideBook: ${input.title}`,
            text: `${input.body}\n\nOpen TideBook to view details.`,
          }),
        });
        emailStatus = res.ok ? "sent" : "failed";
      } catch {
        emailStatus = "failed";
      }
    }
  }

  const { error } = await admin.from("notifications").insert({
    recipient_id: input.recipientId,
    type: input.type,
    title: input.title,
    body: input.body,
    action_url: input.actionUrl ?? null,
    email_status: emailStatus,
  });

  return { ok: !error, emailStatus };
}

export async function getUserNotifications(userId: string, limit = 30) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []) as NotificationItem[];
}
