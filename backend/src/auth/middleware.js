import { verifyAccessToken } from "./token.js";

export async function requireAuth(request, response, next) {
  const token = request.cookies?.trimurya_access;
  if (!token) {
    return response.status(401).json({ error: { code: "AUTH_REQUIRED", message: "Sign in to continue." } });
  }

  try {
    request.auth = await verifyAccessToken(token);
    return next();
  } catch {
    response.clearCookie("trimurya_access", { path: "/api", sameSite: "strict", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    return response.status(401).json({ error: { code: "SESSION_INVALID", message: "Your session has expired. Sign in again." } });
  }
}

export function requireRoles(...roles) {
  return (request, response, next) => {
    if (!request.auth || !roles.includes(request.auth.role)) {
      return response.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have access to this area." } });
    }
    return next();
  };
}
