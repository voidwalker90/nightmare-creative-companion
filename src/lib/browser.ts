export type BrowserNavigation = { url: string; title: string };

export function resolveBrowserInput(value: string): BrowserNavigation {
  const input = value.trim();
  if (!input) throw new Error("Enter a web address or search term.");
  const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(input);
  const looksLikeDomain = !/\s/.test(input) && (/^localhost(?::\d+)?$/i.test(input) || input.includes("."));
  let url: URL;
  if (hasProtocol || looksLikeDomain) {
    url = new URL(hasProtocol ? input : `https://${input}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only HTTP and HTTPS web addresses are supported.");
    }
  } else {
    url = new URL("https://www.google.com/search");
    url.searchParams.set("q", input);
  }
  return { url: url.toString(), title: url.hostname.replace(/^www\./, "") || "Web" };
}

export function safeExternalUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Unsupported web address.");
  return url.toString();
}
