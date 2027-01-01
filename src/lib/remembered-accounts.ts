export type RememberedAccount = {
  email: string;
  displayName: string;
};

const STORAGE_KEY = "nightmare-remembered-accounts";

export function getRememberedAccounts(): RememberedAccount[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("Saved accounts are not a list.");
    return parsed.filter(
      (account): account is RememberedAccount =>
        typeof account === "object" &&
        account !== null &&
        "email" in account &&
        typeof account.email === "string" &&
        "displayName" in account &&
        typeof account.displayName === "string",
    );
  } catch (error) {
    console.warn("[NIGHTMARE Auth] Could not read saved accounts.", error);
    return [];
  }
}

export function rememberAccount(email: string | undefined, displayName?: unknown): void {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) return;

  const safeDisplayName =
    typeof displayName === "string" && displayName.trim()
      ? displayName.trim()
      : normalizedEmail.split("@")[0];
  const accounts = getRememberedAccounts().filter(
    (account) => account.email.toLowerCase() !== normalizedEmail,
  );

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ email: normalizedEmail, displayName: safeDisplayName }, ...accounts]),
    );
  } catch (error) {
    console.warn("[NIGHTMARE Auth] Could not save this account on the device.", error);
  }
}
