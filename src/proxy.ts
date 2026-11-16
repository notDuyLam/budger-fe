import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isJwtUnexpired, safeRedirectPath } from "@/lib/auth-token";

// M4 (ARCHITECTURE 3.2): bảo vệ MỌI route trừ danh sách loại trừ trong `config.matcher` và "/" , "/login".
// Chỉ đọc `exp` của JWT tại chỗ (không gọi mạng). Dữ liệu vẫn do RLS bảo vệ; API tự xác thực bằng getUser.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const loggedIn = isJwtUnexpired(request.cookies.get("sb-access-token")?.value);

  if (pathname === "/") return NextResponse.next();

  if (pathname === "/login") {
    // Token hết hạn vẫn cho vào /login: trang login tự làm mới phiên (nếu còn) rồi quay về trang cũ.
    if (!loggedIn) return NextResponse.next();
    return NextResponse.redirect(new URL(safeRedirectPath(request.nextUrl.searchParams.get("redirect")), request.url));
  }

  if (!loggedIn) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname + search);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  // Loại trừ: API (tự xác thực), file tĩnh của Next, favicon và mọi file có đuôi (ảnh, manifest…).
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
