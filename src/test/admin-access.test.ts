import { describe, expect, it } from "vitest";
import { isAuthorizedAdminIdentity } from "@/lib/admin-access";

describe("administrator identity allowlist", () => {
  it("accepts only the two confirmed owner accounts, ignoring email casing", () => {
    expect(isAuthorizedAdminIdentity("westoneboh26@gmail.com", false, "2026-01-01T00:00:00Z")).toBe(
      true,
    );
    expect(
      isAuthorizedAdminIdentity("  354262807@educ.dpcdsb.org ", false, "2026-01-01T00:00:00Z"),
    ).toBe(true);
    expect(isAuthorizedAdminIdentity("WESTONEBOH26@GMAIL.COM", false, "2026-01-01T00:00:00Z")).toBe(
      true,
    );
  });

  it("rejects guests, unconfirmed accounts, and all other emails", () => {
    expect(isAuthorizedAdminIdentity("westoneboh26@gmail.com", true, "2026-01-01T00:00:00Z")).toBe(
      false,
    );
    expect(isAuthorizedAdminIdentity("westoneboh26@gmail.com", false, null)).toBe(false);
    expect(isAuthorizedAdminIdentity("someone@example.com", false, "2026-01-01T00:00:00Z")).toBe(
      false,
    );
    expect(isAuthorizedAdminIdentity(undefined, false, "2026-01-01T00:00:00Z")).toBe(false);
  });
});
