import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useAuth } from "@/components/auth-provider";
import { AuthScreen } from "@/components/auth-screen";
import { AppShell } from "@/components/app-shell";
import { NightmareMark } from "@/components/brand";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const embedded = typeof window !== "undefined" && window.self !== window.top;
  if (loading) return <div className="grid-bg flex min-h-dvh flex-col items-center justify-center bg-background"><NightmareMark className="size-16 animate-neon-pulse text-neon" /><p className="mt-6 font-display text-xs uppercase tracking-[0.3em] text-muted-foreground">Establishing neural link</p><div className="mt-5 h-0.5 w-48 overflow-hidden bg-secondary"><div className="h-full animate-boot bg-primary" /></div></div>;
  if (!session) return <AuthScreen />;
  if (location.pathname === "/desktop" || embedded) return <Outlet />;
  return <AppShell />;
}
