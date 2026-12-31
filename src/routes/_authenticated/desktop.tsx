import { createFileRoute } from "@tanstack/react-router";
import { DesktopEnvironment } from "@/components/desktop-environment";

export const Route = createFileRoute("/_authenticated/desktop")({
  head: () => ({ meta: [{ title: "NIGHTMARE OS — Desktop" }] }),
  component: DesktopEnvironment,
});
