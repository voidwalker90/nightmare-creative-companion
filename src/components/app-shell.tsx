import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot, Brain, ChevronRight, CircleUserRound, Gamepad2, Globe2, Home, Image,
  LayoutGrid, LogOut, Menu, MessageSquarePlus, MoreHorizontal, Pencil,
  Search, Settings, Shield, Sparkles, Trash2, Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/components/auth-provider";
import { BrandLockup, NightmareMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

type Conversation = Database["public"]["Tables"]["conversations"]["Row"];

const navItems = [
  { label: "Home", to: "/home" as const, icon: Home },
  { label: "Browser", to: "/browser" as const, icon: Globe2 },
  { label: "NIGHTMARE AI", to: "/chat" as const, icon: Bot },
  { label: "Games", to: "/games" as const, icon: Gamepad2 },
  { label: "Creation Studio", to: "/studio" as const, icon: Image },
  { label: "AI Tools", to: "/tools" as const, icon: Wrench },
  { label: "Memory", to: "/memory" as const, icon: Brain },
];

function WorkspaceNavigation({ onNavigate, conversations, onNewChat, onRename, onDelete }: {
  onNavigate?: () => void;
  conversations: Conversation[];
  onNewChat: () => void;
  onRename: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
}) {
  const { isAdmin, profile, signOut } = useAuth();
  const location = useLocation();
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-5 py-5"><Link to="/home" onClick={onNavigate}><BrandLockup /></Link></div>
      <div className="neon-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <Button className="mb-5 w-full justify-start gap-2 bg-primary text-primary-foreground shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_25%,transparent)] hover:bg-primary/90" onClick={onNewChat}>
          <MessageSquarePlus className="size-4" /> New transmission
        </Button>
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Platform</p>
        <nav className="space-y-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = item.to === "/chat" ? location.pathname.startsWith("/chat") : location.pathname.startsWith(item.to);
            const Icon = item.icon;
            return <Link key={item.to} to={item.to} onClick={onNavigate} className={cn("group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all", active ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground")}>
              <Icon className={cn("size-4 shrink-0", active && "text-neon")} /><span className="min-w-0 flex-1 truncate">{item.label}</span>{active && <ChevronRight className="size-3 text-neon" />}
            </Link>;
          })}
        </nav>
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between px-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Recent AI chats</p>
            <Link to="/chat" onClick={onNavigate} className="text-muted-foreground hover:text-neon" aria-label="View all chats"><MoreHorizontal className="size-4" /></Link>
          </div>
          <div className="space-y-1">
            {conversations.slice(0, 8).map((conversation) => <div key={conversation.id} className="group relative flex items-center rounded-lg hover:bg-sidebar-accent/50">
              <Link to="/chat/$conversationId" params={{ conversationId: conversation.id }} onClick={onNavigate} className="min-w-0 flex-1 truncate px-3 py-2 text-xs text-muted-foreground group-hover:text-sidebar-foreground">{conversation.title}</Link>
              <div className="absolute right-1 hidden items-center bg-sidebar-accent group-hover:flex">
                <button className="p-1.5 text-muted-foreground hover:text-neon" onClick={() => onRename(conversation)} aria-label={`Rename ${conversation.title}`}><Pencil className="size-3" /></button>
                <button className="p-1.5 text-muted-foreground hover:text-destructive" onClick={() => onDelete(conversation)} aria-label={`Delete ${conversation.title}`}><Trash2 className="size-3" /></button>
              </div>
            </div>)}
            {!conversations.length && <p className="px-3 py-2 text-xs text-muted-foreground">Your conversations will appear here.</p>}
          </div>
        </div>
      </div>
      <div className="border-t border-sidebar-border p-3">
        <div className="mb-2 flex items-center gap-3 px-2 py-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-neon"><CircleUserRound className="size-5" /></div>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{profile?.display_name || "Operator"}</p><p className="text-[10px] uppercase tracking-wider text-success">Neural link online</p></div>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <Link to="/settings" onClick={onNavigate} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><Settings className="size-3.5" /> Settings</Link>
          <Link to="/profile" onClick={onNavigate} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><CircleUserRound className="size-3.5" /> Profile</Link>
          {isAdmin && <Link to="/admin" onClick={onNavigate} className="col-span-2 flex items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><Shield className="size-3.5" /> Admin panel</Link>}
          <button onClick={() => void signOut()} className="col-span-2 flex items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-destructive"><LogOut className="size-3.5" /> Sign out</button>
        </div>
      </div>
    </div>
  );
}

export function AppShell() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Conversation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("conversations").select("*").order("last_message_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },
  });
  const createChat = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to start a conversation.");
      const { data, error } = await supabase.from("conversations").insert({ user_id: user.id, title: "New transmission" }).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: async (conversation) => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setMobileOpen(false);
      void navigate({ to: "/chat/$conversationId", params: { conversationId: conversation.id } });
    },
    onError: (error) => toast.error(error.message),
  });
  const renameChat = useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      const { error } = await supabase.from("conversations").update({ title }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["conversations"] }); setRenameTarget(null); toast.success("Conversation renamed."); },
    onError: (error) => toast.error(error.message),
  });
  const deleteChat = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("conversations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setDeleteTarget(null);
      if (location.pathname.includes(deleteTarget?.id ?? "never")) void navigate({ to: "/chat" });
      toast.success("Conversation deleted.");
    },
    onError: (error) => toast.error(error.message),
  });
  const currentPage = navItems.find((item) => location.pathname.startsWith(item.to))?.label ?? (location.pathname.startsWith("/admin") ? "Admin panel" : "Workspace");
  const navigation = <WorkspaceNavigation onNavigate={() => setMobileOpen(false)} conversations={conversations} onNewChat={() => createChat.mutate()} onRename={setRenameTarget} onDelete={setDeleteTarget} />;

  return (
    <div className="grid-bg flex h-dvh overflow-hidden bg-background">
      <aside className="hidden w-72 shrink-0 border-r border-sidebar-border lg:block">{navigation}</aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[86vw] max-w-80 border-sidebar-border p-0"><SheetHeader className="sr-only"><SheetTitle>Workspace navigation</SheetTitle><SheetDescription>Navigate NIGHTMARE Infinity</SheetDescription></SheetHeader>{navigation}</SheetContent>
      </Sheet>
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu className="size-5" /></Button>
          <div className="lg:hidden"><NightmareMark className="size-7 text-neon" /></div>
          <div className="min-w-0 flex-1"><p className="truncate font-display text-xs font-semibold uppercase tracking-[0.16em] sm:text-sm">{currentPage}</p></div>
          <div className="hidden items-center gap-2 rounded-full border border-success/20 bg-success/5 px-3 py-1.5 text-[10px] uppercase tracking-wider text-success sm:flex"><span className="size-1.5 rounded-full bg-success animate-neon-pulse" /> Systems online</div>
          {isAdmin && <Link to="/admin" className="hidden text-muted-foreground transition-colors hover:text-neon sm:block" aria-label="Open admin panel"><Shield className="size-4" /></Link>}
        </header>
        <Outlet />
      </main>
      <Dialog open={Boolean(renameTarget)} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent><DialogHeader><DialogTitle>Rename transmission</DialogTitle><DialogDescription>Choose a clear name for this conversation.</DialogDescription></DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); const title = new FormData(event.currentTarget).get("title"); if (renameTarget && typeof title === "string" && title.trim()) renameChat.mutate({ id: renameTarget.id, title: title.trim() }); }}>
            <Input name="title" defaultValue={renameTarget?.title ?? ""} maxLength={80} required aria-label="Conversation title" />
            <DialogFooter className="mt-5"><Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>Cancel</Button><Button type="submit" disabled={renameChat.isPending}>Save name</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this transmission?</AlertDialogTitle><AlertDialogDescription>This permanently removes the conversation and its messages.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => deleteTarget && deleteChat.mutate(deleteTarget.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
