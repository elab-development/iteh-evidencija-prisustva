import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const keyLength = 64;

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, keyLength) as Buffer;
  return `scrypt:${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, passwordHash: string | null) {
  if (!passwordHash) {
    return false;
  }

  const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/i.exec(passwordHash);
  if (!match) {
    return false;
  }

  const [, salt, expectedHex] = match;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, keyLength) as Buffer;
  return timingSafeEqual(actual, expected);
}
