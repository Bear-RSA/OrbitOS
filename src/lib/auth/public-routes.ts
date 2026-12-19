/* ------------------------------------------------------------------ */
/*  Public routes                                                      */
/*                                                                     */
/*  Everything reachable without a session cookie. Read by the route   */
/*  gate in `middleware.ts`, and by `AuthProvider`, which has to know  */
/*  when a page it is on could only have been reached WITH a cookie.   */
/*  Edge-safe: no imports, nothing but strings and patterns.           */
/* ------------------------------------------------------------------ */

export const PUBLIC_ROUTES = new Set([
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/join",
  "/pricing",
  "/methodology",
  "/changelog",
  "/privacy",
  "/terms",
  "/security",
  "/contact-sales",
]);

/**
 * Public routes whose path carries an argument, so they cannot be matched
 * by exact set membership.
 *
 * `/rsvp/<token>` is reachable without a session on purpose: the whole
 * point is that a guest with no OrbitOS account can answer an invitation
 * from their inbox. The signed token in the path is the credential, and
 * it is verified server-side in `actions/rsvp` — bouncing these visitors
 * to /login would break the only flow they have.
 *
 * `/call/<roomId>` is the same bargain for a scheduled call. A forwarded
 * link lands someone with no account here, and the page lets them type a
 * name and ask to be let in; whether they ARE is decided server-side in
 * `actions/calls` against the engagement's window and the plan. A member
 * arriving at the same URL is recognised by their session on the page
 * and sent into the app. Only the room-id shape is public — `/call/proof`
 * and anything else under it still needs a session.
 *
 * `/s/<lead id>` is a concept website the MiraiStack sales desk made for a
 * prospect, sent to them as a link. They have no account; the route serves
 * only leads the desk generated a site for (`app/s/[id]/route`). Its
 * `/respond` is the same page's Accept, Feedback and Book a callback
 * buttons; it only ever changes that one lead (`app/s/[id]/respond/route`).
 *
 * `/portal/<token>` is a client's private portal, shared from the desk.
 * They have no account; the 43-character random token is the key, checked
 * server-side against a hash (`lib/desk/portal-store`). `/invoice/<id>`
 * under it shows one of that client's own invoices. Only the token's shape
 * is public: a wrong, expired or switched-off token gets a dead-end page.
 *
 * `/pay/<org>.<invoice>.<signature>` is an invoice's Pay online link, for a
 * client with no account. The HMAC signature is the key, checked in
 * `lib/payments/invoice-pay`; the page only ever asks for what that one
 * invoice says is due (`app/pay/[token]/route`).
 */
export const PUBLIC_PREFIXES = [
  /^\/rsvp\//,
  /^\/call\/r_[0-9a-f]{24}$/,
  /^\/s\/[\w-]{1,80}(\/respond)?$/,
  /^\/portal\/[\w-]{43}(\/invoice\/[\w-]{1,80})?$/,
  /^\/pay\/[\w-]{1,128}\.[\w-]{1,80}\.[\w-]{22}$/,
];

/** True for any path the route gate lets through without a session. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_ROUTES.has(pathname) || PUBLIC_PREFIXES.some((re) => re.test(pathname));
}
