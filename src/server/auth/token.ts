import { SignJWT, jwtVerify } from "jose";
import { SESSION_DAYS } from "./config";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET должен быть задан (≥ 32 символов): openssl rand -base64 48");
  return new TextEncoder().encode(s);
}

export type SessionClaims = { uid: string; sv: number };

export async function signSessionToken(claims: SessionClaims) {
  return new SignJWT({ sv: claims.sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.uid)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifySessionToken(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.sv !== "number") return null;
    return { uid: payload.sub, sv: payload.sv };
  } catch {
    return null;
  }
}
