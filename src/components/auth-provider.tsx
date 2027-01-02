import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { rememberAccount } from "@/lib/remembered-accounts";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type ProfileState = { profile: Profile | null; isAdmin: boolean };

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const EXPLICIT_SIGN_OUT_KEY = "nightmare-explicit-sign-out";

function hasExplicitSignOut() {
  try {
    return localStorage.getItem(EXPLICIT_SIGN_OUT_KEY) === "true";
  } catch (error) {
    console.warn("[NIGHTMARE Auth] Could not read the sign-out preference.", error);
    return false;
  }
}

function setExplicitSignOut(value: boolean) {
  try {
    if (value) localStorage.setItem(EXPLICIT_SIGN_OUT_KEY, "true");
    else localStorage.removeItem(EXPLICIT_SIGN_OUT_KEY);
  } catch (error) {
    console.warn("[NIGHTMARE Auth] Could not save the sign-out preference.", error);
  }
}

async function readProfile(userId: string | undefined): Promise<ProfileState> {
  if (!userId) return { profile: null, isAdmin: false };
  const [profileResult, rolesResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (rolesResult.error) throw rolesResult.error;
  return {
    profile: profileResult.data ?? null,
    isAdmin: rolesResult.data.some((role) => role.role === "admin"),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const profileRequest = useRef(0);

  const refreshProfile = useCallback(async () => {
    const requestId = ++profileRequest.current;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const next = await readProfile(data.session?.user.id);
      if (requestId !== profileRequest.current) return;
      setProfile(next.profile);
      setIsAdmin(next.isAdmin);
    } catch (error) {
      if (requestId !== profileRequest.current) return;
      console.error("[NIGHTMARE Auth] Could not refresh the account profile.", error);
      setProfile(null);
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const applySession = async (nextSession: Session | null, requestId: number) => {
      if (nextSession?.user.email) {
        const metadata = nextSession.user.user_metadata;
        rememberAccount(
          nextSession.user.email,
          metadata["display_name"] ??
            metadata["username"] ??
            metadata["full_name"] ??
            metadata["name"],
        );
      }
      try {
        const next = await readProfile(nextSession?.user.id);
        if (!active || requestId !== profileRequest.current) return;
        setProfile(next.profile);
        setIsAdmin(next.isAdmin);
      } catch (error) {
        if (!active || requestId !== profileRequest.current) return;
        console.error("[NIGHTMARE Auth] Could not load the account profile.", error);
        setProfile(null);
        setIsAdmin(false);
      } finally {
        if (active && requestId === profileRequest.current) setLoading(false);
      }
    };

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_IN") setExplicitSignOut(false);
      const requestId = ++profileRequest.current;
      setSession(nextSession);
      setLoading(true);
      setTimeout(() => {
        void applySession(nextSession, requestId);
      }, 0);
    });

    const initialize = async () => {
      const requestId = profileRequest.current;
      try {
        const { data: sessionData, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!active || requestId !== profileRequest.current) return;
        if (sessionData.session) {
          setSession(sessionData.session);
          await applySession(sessionData.session, requestId);
          return;
        }
        if (hasExplicitSignOut()) {
          setLoading(false);
          return;
        }
        const { data: guestData, error: guestError } = await supabase.auth.signInAnonymously({
          options: { data: { display_name: "Guest", username: "guest" } },
        });
        if (guestError) {
          throw new Error(
            `Could not create a guest account. Enable anonymous sign-ins in Supabase Auth settings. ${guestError.message}`,
          );
        }
        if (!guestData.session) throw new Error("Guest account sign-in did not return a session.");
        if (!active) return;
        const guestRequestId = profileRequest.current;
        setSession(guestData.session);
        await applySession(guestData.session, guestRequestId);
      } catch (error) {
        if (!active || requestId !== profileRequest.current) return;
        console.error("[NIGHTMARE Auth] Could not restore the saved session.", error);
        toast.error(error instanceof Error ? error.message : "Could not create a guest account.");
        setSession(null);
        setProfile(null);
        setIsAdmin(false);
        setLoading(false);
      }
    };
    void initialize();

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    setExplicitSignOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setExplicitSignOut(false);
        throw error;
      }
      profileRequest.current += 1;
      setSession(null);
      setProfile(null);
      setIsAdmin(false);
      setLoading(false);
    } catch (error) {
      setExplicitSignOut(false);
      console.error("[NIGHTMARE Auth] Sign out failed.", error);
      toast.error(error instanceof Error ? error.message : "Sign out failed. Please try again.");
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        isAdmin,
        loading,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
