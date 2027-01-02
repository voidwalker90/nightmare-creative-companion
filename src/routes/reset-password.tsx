import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — NIGHTMARE ∞" },
      { name: "description", content: "Securely reset your NIGHTMARE ∞ account password." },
      { property: "og:title", content: "Reset password — NIGHTMARE ∞" },
      { property: "og:description", content: "Secure account recovery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [valid, setValid] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const hashType = new URLSearchParams(window.location.hash.slice(1)).get("type");
    const queryType = new URLSearchParams(window.location.search).get("type");
    setValid(hashType === "recovery" || queryType === "recovery");

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) setValid(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated");
    void navigate({ to: "/desktop" });
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-5">
      <div className="glass-panel neon-border w-full max-w-md rounded-2xl p-8">
        <BrandLockup className="mb-8" />
        <h1 className="font-display text-2xl font-semibold">Set a new password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Use a unique password for your private workspace.
        </p>
        {valid ? (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                type="password"
                minLength={6}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                required
              />
            </div>
            <Button className="w-full" disabled={loading}>
              {loading ? "Updating…" : "Update password"}
            </Button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-muted-foreground">
              Open this page from the recovery link in your email.
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => void navigate({ to: "/desktop" })}
            >
              Return to sign in
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
