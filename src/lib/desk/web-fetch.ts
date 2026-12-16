import { assertPublicHost } from "./screenshot";

/* ------------------------------------------------------------------ */
/*  Reading a prospect's own website from the server                   */
/*                                                                     */
/*  The address comes from a lead record, so it is checked before     */
/*  every hop: redirects are followed by hand, and each host must      */
/*  resolve to a public address, never this server's own network.     */
/* ------------------------------------------------------------------ */

const UA = "Mozilla/5.0 (compatible; OrbitOSDesk/1.0)";

export async function publicFetch(url: string, ms = 9000, accept = "text/html,image/*,*/*"): Promise<Response> {
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (!/^https?:$/.test(u.protocol)) throw new Error("Not a web address");
    await assertPublicHost(u.hostname);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    let r: Response;
    try {
      r = await fetch(u.href, { signal: ctl.signal, redirect: "manual", headers: { "User-Agent": UA, Accept: accept } });
    } finally {
      clearTimeout(t);
    }
    const next = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!next) {
      Object.defineProperty(r, "finalUrl", { value: u.href });
      return r;
    }
    u = new URL(next, u);
  }
  throw new Error("Too many redirects");
}

/** The address a `publicFetch` response finally came from. */
export const finalUrl = (r: Response, fallback: string) => (r as Response & { finalUrl?: string }).finalUrl || fallback;

/** A lead's website address as a URL, adding https:// when it was typed bare. */
export const siteUrl = (site: unknown) => new URL(/^https?:\/\//i.test(String(site)) ? String(site) : "https://" + String(site));
