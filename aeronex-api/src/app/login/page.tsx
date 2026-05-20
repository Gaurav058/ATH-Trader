import { redirect } from "next/navigation";

/**
 * Defense-in-depth landing page for the API host.
 *
 * The API at api.aeronexsoftsolutions.com has no UI. If a user (or NextAuth
 * internal redirect) ever lands here, we bounce them back to the portal
 * they originally tried to reach (read from callbackUrl), or fall back to
 * the broker portal as the safest default.
 */

const DEFAULT_LOGIN = "https://broker.aeronexsoftsolutions.com/login";

type Props = { searchParams: Promise<{ callbackUrl?: string; error?: string }> };

export default async function ApiLoginRedirect(props: Props) {
  const sp = await props.searchParams;
  let target = DEFAULT_LOGIN;

  if (sp.callbackUrl) {
    try {
      const u = new URL(sp.callbackUrl);
      // Preserve the original host (broker.*, client.*, or tenant white-label)
      // and send them to that host's /login route. Append the original
      // callbackUrl as a query param so the portal can return them after auth.
      const params = new URLSearchParams();
      params.set("callbackUrl", sp.callbackUrl);
      if (sp.error) params.set("error", sp.error);
      target = `${u.protocol}//${u.host}/login?${params.toString()}`;
    } catch {
      // invalid URL — keep default
    }
  }

  redirect(target);
}
