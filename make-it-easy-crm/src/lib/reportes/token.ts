import { randomBytes } from "crypto";

/** Generates a cryptographically secure token for the project's public report portal. */
export function generatePortalToken(): string {
  return randomBytes(24).toString("hex");
}
