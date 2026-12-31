import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => { throw redirect({ to: "/desktop" }); },
  head: () => ({ meta: [{ title: "NIGHTMARE ∞ — Workspace" }, { name: "description", content: "Enter your private NIGHTMARE ∞ AI workspace." }, { property: "og:title", content: "NIGHTMARE ∞" }, { property: "og:description", content: "Enter your private neural intelligence workspace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: () => null,
});
