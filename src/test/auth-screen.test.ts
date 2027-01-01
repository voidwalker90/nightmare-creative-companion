import { describe, expect, it } from "vitest";
import { getOAuthCallbackError } from "@/lib/auth-callback";

describe("OAuth callback errors", () => {
  it("explains cancelled GitHub authorization", () => {
    expect(getOAuthCallbackError("?error=access_denied", "")).toBe(
      "GitHub sign in was cancelled.",
    );
  });

  it("reads provider error descriptions from query and hash callbacks", () => {
    expect(
      getOAuthCallbackError("?error=server_error&error_description=Provider+unavailable", ""),
    ).toBe("Provider unavailable");
    expect(getOAuthCallbackError("", "#error=server_error&error_description=Try+again")).toBe(
      "Try again",
    );
  });

  it("returns no error for a successful callback", () => {
    expect(getOAuthCallbackError("", "#access_token=present")).toBeNull();
  });
});
