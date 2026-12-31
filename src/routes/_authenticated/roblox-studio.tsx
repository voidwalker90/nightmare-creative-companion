import { createFileRoute } from "@tanstack/react-router";
import { Code2, ExternalLink, Monitor, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/roblox-studio")({
  head: () => ({ meta: [{ title: "ROBLOX Studio — NIGHTMARE" }] }),
  component: RobloxStudioPage,
});

const creatorUrl = "https://create.roblox.com/";
const setupUrl = "https://create.roblox.com/docs/studio/setup";
const remoteDesktopUrl = "https://remotedesktop.google.com/access";

function RobloxStudioPage() {
  const [platform, setPlatform] = useState("Checking device…");
  const [supportedDesktop, setSupportedDesktop] = useState(false);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    const agent = navigator.userAgent;
    const isAndroid = /Android/i.test(agent);
    const isSupportedDesktop = /Windows|Macintosh|Mac OS X/i.test(agent);
    setAndroid(isAndroid);
    setSupportedDesktop(isSupportedDesktop);
    setPlatform(
      isAndroid ? "Android" :
        /Windows/i.test(agent) ? "Windows" :
          /Macintosh|Mac OS X/i.test(agent) ? "macOS" : "Other browser",
    );
  }, []);

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="glass-panel flex flex-wrap items-center gap-5 rounded-2xl p-6 sm:p-8">
          <div aria-hidden="true" className="flex size-16 items-center justify-center rounded-2xl bg-secondary text-neon">
            <Code2 className="size-9" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Official creation tools</p>
            <h1 className="mt-1 font-display text-2xl font-bold">ROBLOX Studio</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Use Roblox’s Creator Hub and official Studio installer. NIGHTMARE does not provide modified installers or claim to launch a native app it cannot inspect.
            </p>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2"><Monitor className="size-4 text-success" /><h2 className="font-display text-sm font-semibold">Compatibility</h2></div>
            <p className="mt-3 text-sm">{platform}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {android
                ? "Full Roblox Studio is not officially supported on Android. Use a compatible Windows or Mac computer, or connect to your own remote computer."
                : supportedDesktop
                  ? "Roblox provides Studio for supported Windows and Mac computers. The official setup page handles installation and launch."
                  : "Use a supported Windows or Mac computer for the native Studio application."}
            </p>
            <p className="mt-3 rounded-lg border border-border bg-background/60 p-3 text-[10px] leading-4 text-muted-foreground">
              Installation status: not exposed to this website. Choose the official setup flow on the compatible computer.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold">Creator Hub</h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Sign in directly with Roblox, manage creations, and follow the official Studio setup instructions. If Studio is installed, the Roblox site may offer an OS-mediated open action.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <a href={creatorUrl} target="_blank" rel="noopener noreferrer">
                  Open Creator Hub <ExternalLink className="size-4" />
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={setupUrl} target="_blank" rel="noopener noreferrer">
                  Official Studio setup <ExternalLink className="size-4" />
                </a>
              </Button>
            </div>
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2"><Smartphone className="size-4 text-violet" /><h2 className="font-display text-sm font-semibold">Legitimate remote access</h2></div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            To use Studio from a tablet, install and configure a reputable remote-desktop tool on a Windows or Mac computer you own or are authorized to access. Keep that computer powered on, use its official account-based pairing, and enable multi-factor authentication. NIGHTMARE never receives the remote-access password or session.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <a href={remoteDesktopUrl} target="_blank" rel="noopener noreferrer">
              Google Chrome Remote Desktop <ExternalLink className="size-4" />
            </a>
          </Button>
          <p className="mt-3 text-[10px] text-muted-foreground">
            Remote access availability depends on the host OS, network, and your organization’s policies. Do not bypass device or administrator restrictions.
          </p>
        </section>

        <p className="text-center text-[10px] text-muted-foreground">
          Roblox and Roblox Studio are trademarks of Roblox Corporation. NIGHTMARE is independent and is not affiliated with Roblox.
        </p>
      </div>
    </div>
  );
}
