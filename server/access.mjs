// One access table for every API (see review/AUTH_REDESIGN.md §3).
// Levels: public (anyone, guests included), member (signed-in account),
// partner (approved shop owner), partner-or-admin, admin.
// Handlers keep their own checks as a second line of defence.
const RULES = [
  // Admin-only operations
  [/^POST \/api\/operator\/listings\/review$/, "admin"],
  [/^(GET|POST) \/api\/operator\/listings(\/save|\/archive)?$/, "partner-or-admin"],
  [/^(GET|POST) \/api\/operator(\/proposal|\/approve)?$/, "partner-or-admin"],
  [/^(GET|POST) \/api\/operator\//, "admin"],
  // Shop owner workspace
  [/^(GET|POST) \/api\/shop\/(offers|menu|coupons|coupons\/status|coupons\/redeem)$/, "partner"],
  // Coupon redemption / stamps at a shop counter
  [/^POST \/api\/(coupons\/redeem|coupons\/pause|stamps\/challenge)$/, "partner-or-admin"],
  // Signed-in travellers
  [/^(GET|POST) \/api\/shop\/(coupons\/issue|my-vouchers)$/, "member"],
  [/^(GET|POST) \/api\/business\/application$/, "member"],
];
export function accessLevel(method, pathname) {
  const key = method + " " + pathname;
  for (const [re, level] of RULES) if (re.test(key)) return level;
  return "public";
}
// Returns null when allowed, otherwise [status, code].
export function checkAccess(level, s, signedIn) {
  if (level === "public") return null;
  if (level === "member") return signedIn ? null : [401, "SIGN_IN_REQUIRED"];
  if (level === "admin") return s.role === "admin" ? null : [403, "FORBIDDEN"];
  if (level === "partner") return s.role === "partner" ? null : [403, "FORBIDDEN"];
  if (level === "partner-or-admin") return s.role === "partner" || s.role === "admin" ? null : [403, "FORBIDDEN"];
  return [403, "FORBIDDEN"];
}
