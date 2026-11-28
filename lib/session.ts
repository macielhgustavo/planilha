import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const sessionAge = 12 * 60 * 60;
const rememberedAge = 30 * 24 * 60 * 60;
const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-diario" : "diario-local";
const cookieOptions = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };
export const schoolUser = "secretaria";
const digest = (value: string) => createHash("sha256").update(value).digest();
const sign = (password: string, value: string) => createHmac("sha256", password).update("diario-session:v2:").update(value).digest();

export function configuredPassword() {
  const password = process.env.DIARIO_PASSWORD;
  return password && password.length >= 20 ? password : null;
}

export function matchesLogin(secret: string, username: unknown, password: unknown) {
  if (typeof username !== "string" || typeof password !== "string" || password.length > 256) return false;
  const match = timingSafeEqual(digest(secret), digest(password));
  return match && username.trim().toLowerCase() === schoolUser;
}

export async function hasSession() {
  const password = configuredPassword();
  const value = (await cookies()).get(cookieName)?.value;
  if (!password || !value || !/^\d{10}\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const [expiry, nonce, signature] = value.split(".");
  const remaining = Number(expiry) - Math.floor(Date.now() / 1000);
  return remaining > 0 && remaining <= rememberedAge && timingSafeEqual(sign(password, `${expiry}.${nonce}`), Buffer.from(signature, "base64url"));
}

export function sessionResponse(password: string | null, remember = false) {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  if (!password) {
    response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  const maxAge = remember ? rememberedAge : sessionAge;
  const expiry = Math.floor(Date.now() / 1000) + maxAge;
  const token = `${expiry}.${randomBytes(18).toString("base64url")}`;
  response.cookies.set(cookieName, `${token}.${sign(password, token).toString("base64url")}`, { ...cookieOptions, ...(remember ? { maxAge } : {}) });
  return response;
}
