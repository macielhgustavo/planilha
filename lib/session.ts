import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const maxAge = 12 * 60 * 60;
const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-diario" : "diario-local";
const cookieOptions = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };
const digest = (value: string) => createHash("sha256").update(value).digest();
const sign = (code: string, value: string) => createHmac("sha256", code).update("diario-session:v1:").update(value).digest();

export function configuredCode() {
  const code = process.env.DIARIO_ACCESS_CODE;
  return code && code.length >= 32 ? code : null;
}

export function matchesCode(code: string, value: unknown) {
  return typeof value === "string" && value.length <= 256 && timingSafeEqual(digest(code), digest(value));
}

export async function hasSession() {
  const code = configuredCode();
  const value = (await cookies()).get(cookieName)?.value;
  if (!code || !value || !/^\d{10}\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const [expiry, nonce, signature] = value.split(".");
  const remaining = Number(expiry) - Math.floor(Date.now() / 1000);
  return remaining > 0 && remaining <= maxAge && timingSafeEqual(sign(code, `${expiry}.${nonce}`), Buffer.from(signature, "base64url"));
}

export function sessionResponse(code: string | null) {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  if (!code) {
    response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  const expiry = Math.floor(Date.now() / 1000) + maxAge;
  const token = `${expiry}.${randomBytes(18).toString("base64url")}`;
  response.cookies.set(cookieName, `${token}.${sign(code, token).toString("base64url")}`, { ...cookieOptions, maxAge });
  return response;
}
