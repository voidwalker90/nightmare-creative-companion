import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import { isAuthorizedAdminIdentity } from "./admin-access";

const settingsSchema = z.object({
  defaultModel: z.literal("openai/gpt-6.1-sol"),
  systemPrompt: z.string().trim().min(10).max(8000),
  webSearchEnabled: z.boolean(),
});

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profiles, usage, settings, authUsers, buckets] = await Promise.all([
      supabaseAdmin.from("profiles").select("*").order("created_at", { ascending: false }),
      supabaseAdmin
        .from("usage_events")
        .select("user_id, kind, model, input_tokens, output_tokens, created_at")
        .order("created_at", { ascending: false })
        .limit(500),
      supabaseAdmin.from("system_settings").select("*").eq("id", "global").single(),
      supabaseAdmin.auth.admin.listUsers({ perPage: 100 }),
      supabaseAdmin.storage.listBuckets(),
    ]);
    for (const result of [profiles, usage, settings]) if (result.error) throw result.error;
    if (authUsers.error) throw authUsers.error;
    const userById = new Map(authUsers.data.users.map((user) => [user.id, user]));
    return {
      users: (profiles.data ?? []).map((profile) => ({
        id: profile.id,
        displayName: profile.display_name,
        email: userById.get(profile.id)?.email ?? "",
        suspended: Boolean(profile.suspended_at),
        createdAt: profile.created_at,
        role: isAuthorizedAdminIdentity(
          userById.get(profile.id)?.email,
          userById.get(profile.id)?.is_anonymous,
          userById.get(profile.id)?.email_confirmed_at,
        )
          ? "admin"
          : "user",
      })),
      usage: usage.data ?? [],
      settings: settings.data,
      monitoring: {
        database: "online",
        storage: buckets.data?.some((bucket) => bucket.name === "documents")
          ? "online"
          : "unavailable",
        gateway: process.env["LOVABLE_API_KEY"] ? "configured" : "unavailable",
      },
    };
  });

export const updateSystemSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => settingsSchema.parse(data))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("system_settings")
      .update({
        default_model: data.defaultModel,
        system_prompt: data.systemPrompt,
        web_search_enabled: data.webSearchEnabled,
        updated_by: context.userId,
      })
      .eq("id", "global");
    if (error) throw error;
    return { success: true };
  });

export const setUserSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ userId: z.string().uuid(), suspended: z.boolean() }).parse(data),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    if (data.userId === context.userId && data.suspended)
      throw new Error("You cannot suspend your own account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ suspended_at: data.suspended ? new Date().toISOString() : null })
      .eq("id", data.userId);
    if (error) throw error;
    return { success: true };
  });
