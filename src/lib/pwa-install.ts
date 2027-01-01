export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallPromptListener = (event: InstallPromptEvent | null) => void;

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<InstallPromptListener>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    listeners.forEach((listener) => listener(deferredPrompt));
  });
}

export function subscribeToInstallPrompt(listener: InstallPromptListener) {
  listeners.add(listener);
  listener(deferredPrompt);
  return () => listeners.delete(listener);
}

export function clearInstallPrompt(event?: InstallPromptEvent) {
  if (event && deferredPrompt !== event) return;
  deferredPrompt = null;
  listeners.forEach((listener) => listener(null));
}
