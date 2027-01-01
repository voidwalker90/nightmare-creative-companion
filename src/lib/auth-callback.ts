export function getOAuthCallbackError(search: string, hash: string) {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const error = searchParams.get("error") ?? hashParams.get("error");
  const description =
    searchParams.get("error_description") ?? hashParams.get("error_description");
  if (!error && !description) return null;
  if (error === "access_denied") return "GitHub sign in was cancelled.";
  return description || "Authentication failed. Please try again.";
}
