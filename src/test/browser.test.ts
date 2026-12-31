import { describe, expect, it } from "vitest";
import { resolveBrowserInput, safeExternalUrl } from "@/lib/browser";

describe("browser navigation", () => {
  it("uses DuckDuckGo for search terms", () => {
    const result = resolveBrowserInput("nightmare creative tools");
    const url = new URL(result.url);

    expect(url.hostname).toBe("duckduckgo.com");
    expect(url.searchParams.get("q")).toBe("nightmare creative tools");
  });

  it("normalizes a domain to HTTPS", () => {
    expect(resolveBrowserInput("example.com").url).toBe("https://example.com/");
  });

  it("rejects unsupported protocols", () => {
    expect(() => resolveBrowserInput("javascript:alert(1)")).toThrow(
      "Only HTTP and HTTPS web addresses are supported.",
    );
  });

  it("allows only HTTP and HTTPS for external navigation", () => {
    expect(safeExternalUrl("https://example.com/path")).toBe("https://example.com/path");
    expect(() => safeExternalUrl("data:text/html,unsafe")).toThrow("Unsupported web address.");
  });
});
