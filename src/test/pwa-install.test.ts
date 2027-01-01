import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearInstallPrompt,
  subscribeToInstallPrompt,
  type InstallPromptEvent,
} from "@/lib/pwa-install";

afterEach(() => {
  clearInstallPrompt();
});

describe("PWA install prompt", () => {
  it("retains the browser prompt for subscribers that mount later", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToInstallPrompt(listener);
    class BeforeInstallPrompt extends Event implements InstallPromptEvent {
      prompt = vi.fn(async () => undefined);
      userChoice = Promise.resolve({ outcome: "accepted" as const });
    }
    const event = new BeforeInstallPrompt("beforeinstallprompt", { cancelable: true });

    window.dispatchEvent(event);
    unsubscribe();
    const laterSubscriber = vi.fn();
    const unsubscribeLater = subscribeToInstallPrompt(laterSubscriber);

    expect(event.defaultPrevented).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(event);
    expect(laterSubscriber).toHaveBeenCalledWith(event);
    unsubscribeLater();
  });
});
