import { OrbitLoader } from "@/components/brand/orbit-loader";

/**
 * Route-transition fallback for the whole app.
 *
 * This renders before any client code runs, so it cannot read the theme from
 * the auth profile — it relies on `data-theme` already being on <html>, which
 * `ThemeScript` stamps synchronously in <head>. Everything here is therefore
 * a token, never a literal: a hardcoded dark panel would flash on every
 * navigation for anyone using the light theme.
 *
 * It waits 200ms, then fades in quickly. Most navigations finish inside
 * that, so they go straight to the page; the old one-second fade began on
 * every click and was cut off half-drawn, which read as a flicker.
 */
export default function Loading() {
  return (
    <div className="animate-in fade-in flex min-h-[100dvh] w-full flex-col items-center justify-center gap-6 bg-ground duration-300 delay-200">
      <OrbitLoader />

      <div className="flex flex-col items-center gap-2">
        <span className="text-[12px] text-ink-dim">
          Loading…
        </span>
        <div className="h-px w-24 bg-gradient-to-r from-transparent via-line/[0.14] to-transparent" />
      </div>
    </div>
  );
}
