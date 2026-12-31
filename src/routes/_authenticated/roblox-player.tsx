import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Gamepad2, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/roblox-player")({
  head: () => ({ meta: [{ title: "ROBLOX Player — NIGHTMARE" }] }),
  component: RobloxPlayerPage,
});

const playStoreUrl = "https://play.google.com/store/apps/details?id=com.roblox.client";
const robloxLaunchUrl = "https://www.roblox.com/home";

function RobloxPlayerPage() {
  const [platform, setPlatform] = useState("Checking device…");
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    const agent = navigator.userAgent;
    const isAndroid = /Android/i.test(agent);
    setAndroid(isAndroid);
    setPlatform(
      isAndroid ? "Android" :
        /iPhone|iPad|iPod/i.test(agent) ? "iOS/iPadOS" :
          /Windows/i.test(agent) ? "Windows" :
            /Macintosh|Mac OS X/i.test(agent) ? "macOS" : "Other browser",
    );
  }, []);

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="glass-panel flex flex-wrap items-center gap-5 rounded-2xl p-6 sm:p-8">
          <div aria-hidden="true" className="flex size-16 items-center justify-center rounded-2xl bg-black text-white">
            <Gamepad2 className="size-9" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Official application links</p>
            <h1 className="mt-1 font-display text-2xl font-bold">ROBLOX Player</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Access Roblox through official Roblox and Google Play pages. NIGHTMARE does not install or distribute app packages.
            </p>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2"><Smartphone className="size-4 text-success" /><h2 className="font-display text-sm font-semibold">Device compatibility</h2></div>
            <p className="mt-3 text-sm">{platform}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {android
                ? "The official Android listing is available through Google Play. Google Play verifies device compatibility and manages installation."
                : "Android installation is handled by Google Play. Other devices should use Roblox’s official website or their platform’s official app listing."}
            </p>
            <p className="mt-3 rounded-lg border border-border bg-background/60 p-3 text-[10px] leading-4 text-muted-foreground">
              Installation status: not exposed to this website. NIGHTMARE will not claim the app is installed.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold">Launch Roblox</h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              This official Roblox link may hand off to the installed Roblox app when the operating system and browser support it. Otherwise, Roblox opens in the browser.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <a href={robloxLaunchUrl} target="_blank" rel="noopener noreferrer">
                  Open Roblox <ExternalLink className="size-4" />
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={playStoreUrl} target="_blank" rel="noopener noreferrer">
                  Open Google Play listing <ExternalLink className="size-4" />
                </a>
              </Button>
            </div>
          </div>
        </section>

        <p className="text-center text-[10px] text-muted-foreground">
          Roblox and the Roblox logo are trademarks of Roblox Corporation. NIGHTMARE is an independent integration and is not affiliated with Roblox.
        </p>
      </div>
    </div>
  );
}
