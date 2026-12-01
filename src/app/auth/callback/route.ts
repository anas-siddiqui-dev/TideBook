import { NextResponse } from "next/server";
import { getSafeInternalRedirectPath } from "@/lib/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const requestedNext = getSafeInternalRedirectPath(searchParams.get("next"));
  const roleParam = searchParams.get("role");
  const cookieRole = request.headers
    .get("cookie")
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("tidebook_role="))
    ?.split("=")[1];
  const selectedRole =
    roleParam === "partner" || cookieRole === "partner" ? "partner" : "customer";

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        let destination = requestedNext;
        if (selectedRole === "partner") {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: vendor } = await supabase
              .from("vendors")
              .select("id")
              .eq("owner_id", user.id)
              .maybeSingle();
            destination = vendor ? "/provider" : "/vendor/register";
          }
        }
        const redirect = NextResponse.redirect(new URL(destination, origin));
        redirect.cookies.set("tidebook_role", selectedRole, {
          path: "/",
          maxAge: 60 * 60 * 24 * 365,
          sameSite: "lax",
        });
        return redirect;
      }
    }
  }

  return NextResponse.redirect(
    new URL("/login?error=auth_callback_failed", origin)
  );
}
