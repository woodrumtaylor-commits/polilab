import "server-only";
import { randomInt, randomUUID } from "node:crypto";

export const newId = () => randomUUID();

/** No I, L, O, 0 or 1: these are easily misread on a projector. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 7;

export function newJoinCode(): string {
  return Array.from({ length: JOIN_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** Accepts what people actually type: lower case, spaces, hyphens. */
export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/g, "");
}

/** A readable temporary password, e.g. "HK4M-9TQX-B2RW" (about 59 bits). */
export function newTemporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}
