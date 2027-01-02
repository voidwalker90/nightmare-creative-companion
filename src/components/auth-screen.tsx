import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, Github, LockKeyhole, Mail, UserRound } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { getOAuthCallbackError } from "@/lib/auth-callback";
import { getRememberedAccounts, type RememberedAccount } from "@/lib/remembered-accounts";
import { lovable } from "@/integrations/lovable";
import { BrandLockup } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "sign-in" | "sign-up" | "forgot";

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      className="size-[18px]"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AuthScreen() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [rememberedAccounts, setRememberedAccounts] = useState<RememberedAccount[]>([]);
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const callbackError = getOAuthCallbackError(window.location.search, window.location.hash);
    if (callbackError) setError(callbackError);
    const accounts = getRememberedAccounts();
    setRememberedAccounts(accounts);
    if (accounts[0]) setEmail(accounts[0].email);
  }, []);

  const matchingAccount = rememberedAccounts.find(
    (account) => account.email.toLowerCase() === email.trim().toLowerCase(),
  );

  const handleEmail = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setMessage("Recovery link sent. Check your email to continue.");
      } else if (mode === "sign-up") {
        const normalizedUsername = username.trim();
        if (!/^[A-Za-z0-9_]{3,24}$/.test(normalizedUsername)) {
          throw new Error(
            "Username must be 3–24 characters using letters, numbers, or underscores.",
          );
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: normalizedUsername, username: normalizedUsername },
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage(
            "Check your email to confirm your account, then sign in with your email and password.",
          );
          return;
        }
        await navigate({ to: "/desktop" });
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/desktop` },
      });
      if (oauthError) throw oauthError;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `${provider} sign in failed. Try again.`);
    } finally {
      setLoading(false);
    }
  };

  const handleLovableOAuth = async () => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await lovable.auth.signInWithOAuth("lovable", {
        redirect_uri: `${window.location.origin}/desktop`,
      });
      if (result.error) throw result.error;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Lovable sign in failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-50" />
      <div className="pointer-events-none absolute -left-40 top-0 size-[32rem] rounded-full bg-violet/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 bottom-0 size-[32rem] rounded-full bg-primary/10 blur-3xl" />
      <div className="relative mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1.1fr_0.9fr]">
        <section className="hidden flex-col justify-between p-12 lg:flex">
          <BrandLockup />
          <div className="max-w-xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-primary">
              <span className="size-1.5 animate-neon-pulse rounded-full bg-primary" /> Neural core
              online
            </div>
            <h1 className="font-display text-5xl font-bold leading-tight tracking-tight xl:text-6xl">
              Intelligence
              <br />
              <span className="text-gradient glow-text">without limits.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-8 text-muted-foreground">
              A private AI command center for conversation, creation, research, and everything you
              imagine next.
            </p>
            <div className="mt-10 grid grid-cols-3 gap-4 text-xs uppercase tracking-widest text-muted-foreground">
              {["Private by design", "Streaming native", "Built for creation"].map((item) => (
                <div key={item} className="border-l border-primary/40 pl-3">
                  {item}
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs tracking-widest text-muted-foreground">
            NIGHTMARE ∞ / SECURE ACCESS TERMINAL
          </p>
        </section>
        <section className="flex items-center justify-center p-5 sm:p-10">
          <div className="w-full max-w-md">
            <BrandLockup className="mb-10 lg:hidden" />
            <div className="glass-panel neon-border rounded-2xl p-6 sm:p-8">
              <div className="mb-8">
                <p className="text-xs uppercase tracking-[0.25em] text-primary">Identity gateway</p>
                <h2 className="mt-2 font-display text-2xl font-semibold">
                  {mode === "sign-up"
                    ? "Create your identity"
                    : mode === "forgot"
                      ? "Recover access"
                      : matchingAccount
                        ? `Welcome back, ${matchingAccount.displayName}`
                        : "Welcome back"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {mode === "sign-up"
                    ? "Your private neural workspace starts here."
                    : mode === "forgot"
                      ? "We will send a secure recovery link."
                      : "Enter your credentials to reconnect."}
                </p>
              </div>
              <form className="space-y-4" onSubmit={handleEmail}>
                {mode === "sign-in" && rememberedAccounts.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="saved-account">Accounts saved on this device</Label>
                    <select
                      id="saved-account"
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                      value={matchingAccount?.email ?? ""}
                      onChange={(event) => setEmail(event.target.value)}
                    >
                      <option value="">Choose a saved account</option>
                      {rememberedAccounts.map((account) => (
                        <option key={account.email} value={account.email}>
                          {account.displayName} ({account.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {mode === "sign-up" && (
                  <div className="space-y-2">
                    <Label htmlFor="username">Username</Label>
                    <div className="relative">
                      <UserRound className="absolute left-3 top-3 size-4 text-muted-foreground" />
                      <Input
                        id="username"
                        className="pl-9"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="neural_operator"
                        autoComplete="username"
                        autoCapitalize="none"
                        minLength={3}
                        maxLength={24}
                        pattern="[A-Za-z0-9_]{3,24}"
                        title="Use 3–24 letters, numbers, or underscores."
                        required
                      />
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="email">Email address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 size-4 text-muted-foreground" />
                    <Input
                      id="email"
                      className="pl-9"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@domain.com"
                      required
                    />
                  </div>
                </div>
                {mode !== "forgot" && (
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                      <Input
                        id="password"
                        className="px-9"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="At least 6 characters"
                        minLength={6}
                        required
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPassword((value) => !value)}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                )}
                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}
                {message && (
                  <div className="space-y-2">
                    <p
                      role="status"
                      className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success"
                    >
                      {message}
                    </p>
                    {mode === "sign-up" && (
                      <button
                        type="button"
                        className="text-sm text-primary hover:underline"
                        onClick={() => {
                          setMode("sign-in");
                          setMessage("");
                          setError("");
                        }}
                      >
                        Back to email sign in
                      </button>
                    )}
                  </div>
                )}
                <Button className="w-full" disabled={loading} size="lg">
                  {loading
                    ? "Connecting…"
                    : mode === "sign-up"
                      ? "Create Account"
                      : mode === "forgot"
                        ? "Send recovery link"
                        : "Enter NIGHTMARE"}
                  <ArrowRight className="size-4" />
                </Button>
              </form>
              {mode !== "forgot" && (
                <>
                  <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    or continue with
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="grid gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={loading}
                      onClick={() => void handleOAuth("github")}
                    >
                      <Github className="size-[18px]" />
                      Continue with GitHub
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={loading}
                      onClick={() => void handleOAuth("google")}
                      style={{
                        backgroundColor: "#131314",
                        borderColor: "#8E918F",
                        color: "#E3E3E3",
                      }}
                    >
                      <GoogleMark />
                      Continue with Google
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={loading}
                      onClick={() => void handleLovableOAuth()}
                    >
                      <LovableMark className="size-[18px]" />
                      Continue with Lovable
                    </Button>
                  </div>
                </>
              )}
              <div className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "sign-in" && (
                  <>
                    <button
                      className="text-primary hover:underline"
                      onClick={() => {
                        setMode("forgot");
                        setError("");
                      }}
                    >
                      Forgot password?
                    </button>
                    <div className="mt-3">
                      New to NIGHTMARE?{" "}
                      <button
                        className="text-foreground hover:text-primary"
                        onClick={() => {
                          setMode("sign-up");
                          setError("");
                        }}
                      >
                        Create an account
                      </button>
                    </div>
                  </>
                )}
                {mode === "sign-up" && (
                  <>
                    Already have an account?{" "}
                    <button
                      className="text-primary hover:underline"
                      onClick={() => {
                        setMode("sign-in");
                        setError("");
                      }}
                    >
                      Sign in
                    </button>
                  </>
                )}
                {mode === "forgot" && (
                  <button
                    className="text-primary hover:underline"
                    onClick={() => {
                      setMode("sign-in");
                      setError("");
                    }}
                  >
                    Back to sign in
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
