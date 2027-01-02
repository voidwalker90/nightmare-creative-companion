import { isAuthorizedAdminIdentity } from "./admin-access";

export async function assertAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user) throw new Error("Administrator access required.");
  if (
    !isAuthorizedAdminIdentity(
      data.user.email,
      data.user.is_anonymous,
      data.user.email_confirmed_at,
    )
  ) {
    throw new Error("Administrator access required.");
  }
}
