import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type AuthenticatedAIContext = { supabase: SupabaseClient<Database>; userId: string };

export async function authenticateAIRequest(request: Request): Promise<AuthenticatedAIContext> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("The backend is not configured.");
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) throw new Error("Sign in to use AI features.");
  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) throw new Error("Your session is invalid. Sign in again.");
  const { data: profile, error: profileError } = await supabase.from("profiles").select("suspended_at").eq("id", user.id).single();
  if (profileError) throw new Error("Your profile could not be verified.");
  if (profile.suspended_at) throw new Error("This account is suspended. Contact the administrator.");
  return { supabase, userId: user.id };
}

export function publicAIError(error: unknown) {
  console.error("[NIGHTMARE AI]", error);
  return "The AI service could not complete this request. Please try again.";
}
