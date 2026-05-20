/**
 * isSafeLocalPath — defense-in-depth guard for client-side navigation.
 *
 * Returns true ONLY when `p` is a relative path starting with a single
 * forward slash, i.e. a safe in-app route. Rejects:
 *   • non-strings, empty strings
 *   • protocol-relative URLs ("//evil.com")
 *   • backslash-prefixed paths ("/\evil.com") that some browsers treat
 *     as protocol-relative
 *   • absolute http(s) URLs
 *
 * Use this around router.push() / Link href whenever the path comes from
 * an untrusted source (LLM reply, API response, query param).
 */
export function isSafeLocalPath(p: unknown): p is string {
  return (
    typeof p === "string" &&
    p.length > 0 &&
    p.startsWith("/") &&
    !p.startsWith("//") &&
    !p.startsWith("/\\")
  );
}
