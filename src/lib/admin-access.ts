const ADMIN_EMAILS = new Set(["westoneboh26@gmail.com", "354262807@educ.dpcdsb.org"]);

export function isAuthorizedAdminIdentity(
  email: string | null | undefined,
  isAnonymous: boolean | undefined,
  emailConfirmedAt: string | null | undefined,
) {
  return (
    !isAnonymous &&
    Boolean(emailConfirmedAt) &&
    typeof email === "string" &&
    ADMIN_EMAILS.has(email.trim().toLowerCase())
  );
}
