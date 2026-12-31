import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";

const settingsSchema = z.object({
  defaultModel: z.literal("openai/gpt-6.1-sol"),
  systemPrompt: z.string().trim().min(10).max(8000),
  webSearchEnabled: z.boolean(),
});

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profiles, roles, usage, settings, authUsers, buckets] = await Promise.all([
      supabaseAdmin.from("profiles").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("user_roles").select("user_id, role"),
      supabaseAdmin.from("usage_events").select("user_id, kind, model, input_tokens, output_tokens, created_at").order("created_at", { ascending: false }).limit(500),
      supabaseAdmin.from("system_settings").select("*").eq("id", "global").single(),
      supabaseAdmin.auth.admin.listUsers({ perPage: 100 }),
      supabaseAdmin.storage.listBuckets(),
    ]);
    for (const result of [profiles, roles, usage, settings]) if (result.error) throw result.error;
    if (authUsers.error) throw authUsers.error;
    const emailById = new Map(authUsers.data.users.map((user) => [user.id, user.email ?? ""]));
    return {
      users: (profiles.data ?? []).map((profile) => ({
        id: profile.id,
        displayName: profile.display_name,
        email: emailById.get(profile.id) ?? "",
        suspended: Boolean(profile.suspended_at),
        createdAt: profile.created_at,
        role: (roles.data ?? []).some((role) => role.user_id === profile.id && role.role === "admin") ? "admin" : "user",
      })),
      usage: usage.data ?? [],
      settings: settings.data,
      monitoring: {
        database: "online",
        storage: buckets.data?.some((bucket) => bucket.name === "documents") ? "online" : "unavailable",
        gateway: process.env["LOVABLE_API_KEY"] ? "configured" : "unavailable",
      },
    };
  });

export const updateSystemSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => settingsSchema.parse(data))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("system_settings").update({
      default_model: data.defaultModel,
      system_prompt: data.systemPrompt,
      web_search_enabled: data.webSearchEnabled,
      updated_by: context.userId,
    }).eq("id", "global");
    if (error) throw error;
    return { success: true };
  });

export const setUserSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid(), suspended: z.boolean() }).parse(data))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId && data.suspended) throw new Error("You cannot suspend your own account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("profiles").update({ suspended_at: data.suspended ? new Date().toISOString() : null }).eq("id", data.userId);
    if (error) throw error;
    return { success: true };
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid(), role: z.enum(["admin", "user"]) }).parse(data))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId && data.role !== "admin") throw new Error("You cannot remove your own administrator role.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.role === "admin") {
      const { error } = await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const { error: deleteError } = await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "admin");
      if (deleteError) throw deleteError;
      const { error } = await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: "user" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (error) throw error;
    }
    return { success: true };
  });
