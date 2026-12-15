import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDatabase } from "../db/client";
import { roles, users } from "../db/schema";

export const sessionCookieName = "iteh_session";
export const sessionDurationSeconds = 8 * 60 * 60;
const tokenIssuer = "iteh-evidencija-prisustva";

export type AuthenticatedUser = {
  id: string;
  fullName: string;
  email: string;
  role: { code: string; name: string };
};

function getJwtSecret() {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_JWT_SECRET nije podešen ili nema dovoljnu dužinu.");
  }
  return secret;
}

function encode(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

function sign(unsignedToken: string) {
  return createHmac("sha256", getJwtSecret()).update(unsignedToken).digest("base64url");
}

export function createSessionToken(userId: string, now = Math.floor(Date.now() / 1000)) {
  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encode(JSON.stringify({
    sub: userId,
    iss: tokenIssuer,
    iat: now,
    exp: now + sessionDurationSeconds,
  }));
  const unsignedToken = `${header}.${payload}`;
  return `${unsignedToken}.${sign(unsignedToken)}`;
}

function decodeSegment(segment: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    return null;
  }
  try {
    const decoded = Buffer.from(segment, "base64url");
    if (decoded.toString("base64url") !== segment) {
      return null;
    }
    return decoded.toString("utf8");
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string, now = Math.floor(Date.now() / 1000)) {
  if (token.length > 2048) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, receivedSignature] = parts;
  const headerText = decodeSegment(encodedHeader);
  const payloadText = decodeSegment(encodedPayload);
  if (!headerText || !payloadText || !/^[A-Za-z0-9_-]+$/.test(receivedSignature)) {
    return null;
  }

  try {
    const header: unknown = JSON.parse(headerText);
    const payload: unknown = JSON.parse(payloadText);
    if (!header || typeof header !== "object" || !payload || typeof payload !== "object") {
      return null;
    }

    const jwtHeader = header as Record<string, unknown>;
    const claims = payload as Record<string, unknown>;
    if (jwtHeader.alg !== "HS256" || jwtHeader.typ !== "JWT") {
      return null;
    }

    const expectedSignature = Buffer.from(sign(`${encodedHeader}.${encodedPayload}`), "base64url");
    const actualSignature = Buffer.from(receivedSignature, "base64url");
    if (expectedSignature.length !== actualSignature.length
      || !timingSafeEqual(expectedSignature, actualSignature)) {
      return null;
    }

    if (typeof claims.sub !== "string"
      || typeof claims.iat !== "number"
      || typeof claims.exp !== "number"
      || claims.iss !== tokenIssuer
      || !Number.isInteger(claims.iat)
      || !Number.isInteger(claims.exp)
      || claims.iat > now + 60
      || claims.exp <= now
      || claims.exp - claims.iat !== sessionDurationSeconds) {
      return null;
    }

    return { userId: claims.sub };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (!token) {
    return null;
  }

  const session = verifySessionToken(token);
  if (!session) {
    return null;
  }

  const [user] = await getDatabase()
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      roleCode: roles.code,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: { code: user.roleCode, name: user.roleName },
  };
}
