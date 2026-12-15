import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./lib/auth/token";
import {
  canAccessRoute,
  getDefaultDashboardPath,
} from "./lib/permissions/roles";
import { findSectionByApiPath } from "./lib/permissions/sidebar";

// /non-gst has its own separate login (see lib/auth/non-gst.ts) and checks it itself.
const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
  "/api/auth/setup",
  "/api/auth/status",
  "/api/health",
  "/non-gst",
  "/api/non-gst",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(
        new URL(getDefaultDashboardPath(session.role), request.url)
      );
    }
    return NextResponse.next();
  }

  if (isPublic) {
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/" || pathname === "/dashboard") {
    return NextResponse.redirect(
      new URL(getDefaultDashboardPath(session.role), request.url)
    );
  }

  // APIs owned by a sidebar section the admin turned off for this role
  // (Access Control). Admin is never blocked; other APIs skip the database.
  if (
    pathname.startsWith("/api/") &&
    session.role !== "admin" &&
    findSectionByApiPath(pathname)
  ) {
    const { canRoleCallApi } = await import("./lib/permissions/access-control");
    if (!(await canRoleCallApi(session.role, pathname))) {
      return NextResponse.json(
        { error: "This section is not enabled for your role" },
        { status: 403 }
      );
    }
  }

  if (!pathname.startsWith("/api/") && !canAccessRoute(session.role, pathname)) {
    return NextResponse.redirect(
      new URL(getDefaultDashboardPath(session.role), request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
