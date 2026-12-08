import { createHmac } from "node:crypto";
import { aadhaarDigits } from "@kya/shared";
import { env } from "./env";

/**
 * Aadhaar is looked up by a keyed hash and shown only as its last 4 digits; the full number is
 * never stored or logged. Keyed (HMAC), because 10^11 possible numbers make a plain hash reversible.
 */
export function aadhaarHash(aadhaar: string): string {
  return createHmac("sha256", env().AADHAAR_HASH_KEY).update(aadhaarDigits(aadhaar)).digest("hex");
}
export const aadhaarLast4 = (aadhaar: string): string => aadhaarDigits(aadhaar).slice(-4);
