/**
 * Auth.js stores JWT `iat` in unix seconds.
 * A token is stale when that second is earlier than the password change.
 * Login in the same second as the change stays valid.
 */
export function isJwtIssuedBeforePasswordChange(
  issuedAtSeconds: number | null | undefined,
  passwordChangedAt: Date | null | undefined,
): boolean {
  if (!passwordChangedAt || issuedAtSeconds == null || !Number.isFinite(issuedAtSeconds)) {
    return false;
  }
  return issuedAtSeconds < Math.floor(passwordChangedAt.getTime() / 1000);
}
