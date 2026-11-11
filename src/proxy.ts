import { NextResponse, type NextRequest } from "next/server";

// Быстрая (оптимистичная) проверка: нет cookie сессии → на /login. Настоящая проверка — на сервере (getSession).
const PUBLIC = ["/login", "/api/health", "/api/auth/login", "/api/auth/locale"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p)) return NextResponse.next();
  if (req.cookies.get("ks_session")?.value) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline.html).*)"],
};
