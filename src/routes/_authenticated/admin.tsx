import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Bot, Database, Shield, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getAdminDashboard,
  setUserRole,
  setUserSuspended,
  updateSystemSettings,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — NIGHTMARE ∞" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ["admin-dashboard"],
    enabled: isAdmin,
    queryFn: () => getAdminDashboard(),
  });
  const [systemPrompt, setSystemPrompt] = useState("");
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  useEffect(() => {
    if (!dashboard.data) return;
    setSystemPrompt(
      dashboard.data.settings?.system_prompt ??
        "You are NIGHTMARE ∞, a precise and creative AI copilot.",
    );
    setWebSearchEnabled(dashboard.data.settings?.web_search_enabled ?? true);
  }, [dashboard.data]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
  const suspend = useMutation({
    mutationFn: (input: { userId: string; suspended: boolean }) =>
      setUserSuspended({ data: input }),
    onSuccess: refresh,
    onError: (error) => toast.error(error.message),
  });
  const role = useMutation({
    mutationFn: (input: { userId: string; role: "admin" | "user" }) => setUserRole({ data: input }),
    onSuccess: refresh,
    onError: (error) => toast.error(error.message),
  });
  const settings = useMutation({
    mutationFn: () =>
      updateSystemSettings({
        data: { defaultModel: "openai/gpt-6.1-sol", systemPrompt, webSearchEnabled },
      }),
    onSuccess: () => {
      toast.success("AI platform settings saved.");
      void refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  if (!isAdmin)
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md text-center">
          <Shield className="mx-auto size-10 text-destructive" />
          <h1 className="mt-4 font-display text-xl font-semibold">Administrator access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This area is restricted to authorized administrators.
          </p>
        </div>
      </div>
    );
  if (dashboard.isLoading)
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">Loading secure dashboard…</div>
    );
  if (dashboard.error)
    return (
      <div role="alert" className="p-8 text-center text-sm text-destructive">
        Dashboard unavailable: {dashboard.error.message}
      </div>
    );
  if (!dashboard.data) return null;

  const users = dashboard.data.users;
  const usage = dashboard.data.usage;
  const aiUsage = usage.filter((entry) => entry.kind !== "image").length;
  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-7">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Control room</p>
          <h1 className="mt-1 font-display text-2xl font-bold">Platform administration</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sensitive operations are authorized again on the server for every request.
          </p>
        </div>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Users} label="Registered users" value={users.length.toLocaleString()} />
          <Stat
            icon={Activity}
            label="Recorded AI requests"
            value={usage.length.toLocaleString()}
            detail="Most recent 500 events"
          />
          <Stat
            icon={Bot}
            label="AI model calls"
            value={aiUsage.toLocaleString()}
            detail="Included in recent usage events"
          />
          <Stat
            icon={Database}
            label="Service status"
            value={dashboard.data.monitoring.database}
            detail={`Storage ${dashboard.data.monitoring.storage} · AI ${dashboard.data.monitoring.gateway}`}
          />
        </section>
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold">User management</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Roles and account suspension are enforced by server-side administrator checks.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="p-3">User</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Joined</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-t border-border/60">
                    <td className="p-3">
                      <p>{user.displayName || "Unnamed user"}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </td>
                    <td className="p-3 capitalize">{user.role}</td>
                    <td className="p-3 text-xs">{new Date(user.createdAt).toLocaleDateString()}</td>
                    <td className="p-3">{user.suspended ? "Suspended" : "Active"}</td>
                    <td className="flex gap-2 p-3">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={role.isPending}
                        onClick={() =>
                          role.mutate({
                            userId: user.id,
                            role: user.role === "admin" ? "user" : "admin",
                          })
                        }
                      >
                        {user.role === "admin" ? "Remove admin" : "Make admin"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={suspend.isPending}
                        onClick={() =>
                          suspend.mutate({ userId: user.id, suspended: !user.suspended })
                        }
                      >
                        {user.suspended ? "Restore" : "Suspend"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold">AI configuration</h2>
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                settings.mutate();
              }}
            >
              <label className="block text-xs text-muted-foreground">
                System instructions
                <Textarea
                  value={systemPrompt}
                  onChange={(event) => setSystemPrompt(event.target.value)}
                  required
                  minLength={10}
                  maxLength={8000}
                  className="mt-2 min-h-32"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={webSearchEnabled}
                  onChange={(event) => setWebSearchEnabled(event.target.checked)}
                />{" "}
                Enable optional web search
              </label>
              <p className="text-xs text-muted-foreground">
                Active model: {dashboard.data.settings?.default_model ?? "openai/gpt-6.1-sol"}
              </p>
              <Button type="submit" disabled={settings.isPending}>
                {settings.isPending ? "Saving…" : "Save AI settings"}
              </Button>
            </form>
          </div>
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold">Recent AI activity</h2>
            <div className="mt-4 space-y-2">
              {usage.slice(0, 12).map((event, index) => (
                <div
                  key={`${event.user_id}-${event.created_at}-${index}`}
                  className="flex items-center justify-between gap-3 border-b border-border/50 py-2 text-xs"
                >
                  <span className="capitalize">
                    {event.kind} · {event.model}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {new Date(event.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
              {usage.length === 0 && (
                <p className="text-sm text-muted-foreground">No usage events recorded yet.</p>
              )}
            </div>
          </div>
        </section>
        <p className="text-xs text-muted-foreground">
          Game catalog management, moderation, and social chat administration require additional
          shared platform tables.
        </p>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="glass-panel rounded-xl p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-4 text-neon" />
        {label}
      </div>
      <p className="mt-3 font-display text-2xl font-semibold capitalize">{value}</p>
      {detail && <p className="mt-1 text-[10px] text-muted-foreground">{detail}</p>}
    </div>
  );
}
