import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/* ------------------------------------------------------------------ */
/*  Phone screenshots of a website                                     */
/*                                                                     */
/*  For the before-and-after slider on a concept site's review tab.    */
/*  On Vercel it runs the serverless Chromium shipped with the route   */
/*  (see outputFileTracingIncludes in next.config); on a developer's   */
/*  computer it uses the Chrome installed there.                       */
/* ------------------------------------------------------------------ */

const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

export const domainOf = (s: unknown) =>
  String(s || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/[/?#].*$/, "")
    .toLowerCase();

/** A public-looking hostname: not an IP address, a port, or a local name. */
export const isDomain = (d: string) =>
  /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && !isIP(d) && !/\.(local|internal|localhost)$/.test(d);

const PRIVATE =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe80|::ffff:)/i;

export const isPrivateAddress = (ip: string) => PRIVATE.test(ip);

/** Refuses a name that points back inside a private network. */
export async function assertPublicHost(domain: string): Promise<void> {
  const addresses = await lookup(domain, { all: true });
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new Error("That address is not a public website");
}

async function launch() {
  const { default: puppeteer } = await import("puppeteer-core");
  if (!process.env.VERCEL) return puppeteer.launch({ channel: "chrome", defaultViewport: PHONE });

  const { default: chromium } = await import("@sparticuz/chromium");
  return puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
    executablePath: await chromium.executablePath(),
    headless: "shell",
    defaultViewport: PHONE,
  });
}

/** A JPEG of the first phone screen of `url`. `css` can hide parts of the page first. */
export async function phoneScreenshot(url: string, css?: string): Promise<Buffer> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setUserAgent(UA);
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    // A slow site is photographed as far as it got.
    await page.goto(url, { waitUntil: "load", timeout: 25_000 }).catch((e: Error) => {
      if (!/timeout/i.test(e.message)) throw e;
    });
    if (css) await page.addStyleTag({ content: css });
    await new Promise((r) => setTimeout(r, 1500));
    return Buffer.from(await page.screenshot({ type: "jpeg", quality: 72 }));
  } finally {
    await browser.close();
  }
}

/**
 * An A4 PDF of a page we wrote ourselves (an invoice). Scripts are off and
 * every request is refused, so nothing in the page can reach anywhere.
 */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (r) => void r.abort());
    await page.setContent(html, { waitUntil: "load", timeout: 15_000 });
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true }));
  } finally {
    await browser.close();
  }
}
