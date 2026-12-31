import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ChatWorkspace } from "./chat";

export const Route = createFileRoute("/_authenticated/nexus")({
  validateSearch: (search) =>
    z.object({ id: z.string().uuid().optional(), q: z.string().optional() }).parse(search),
  head: () => ({ meta: [{ title: "NIGHTMARE NEXUS — NIGHTMARE ∞" }] }),
  component: NexusPage,
});

function NexusPage() {
  const { id, q } = Route.useSearch();
  return <ChatWorkspace assistant="nexus" id={id} query={q} />;
}
