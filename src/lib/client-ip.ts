/**
 * The visitor's address, for sign-up and login limits.
 *
 * Anyone can send a made-up X-Forwarded-For header, but each proxy we run adds
 * the address it really saw to the END of the list. So we count from the right:
 * with CloudFront + load balancer (2 proxies) the visitor is 2nd from the end.
 * With 0 trusted proxies the header is ignored and everyone shares one bucket.
 */
export function clientAddress(forwardedFor: string | null, trustedProxies: number): string {
  if (trustedProxies < 1) return "local";
  const list = (forwardedFor ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = list[list.length - trustedProxies];
  return ip ? networkOf(ip) : "unknown";
}

/** One home connection owns a whole IPv6 /64, so limit by that, not by single address. */
function networkOf(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${full.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":")}::/64`;
}
