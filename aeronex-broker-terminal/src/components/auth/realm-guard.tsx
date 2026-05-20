"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession } from "@/lib/session";
import { useSlugPath } from "@/lib/tenant-path";

/**
 * Wraps any page/subtree that must be behind auth + matching realm.
 * Redirects to /login if anonymous; shows a wrong-realm panel if logged in as
 * the wrong kind of user.
 *
 * Auth paths are slug-prefixed (e.g. /toyota/login) because the middleware
 * requires a tenant slug in the visible URL. We endsWith() the trailing
 * segment because usePathname() returns the visible URL after middleware
 * rewrite, not the rewritten internal path.
 */
export function RealmGuard({ children }: { children: React.ReactNode }) {
  const { status, user, expectedRealm, signOut } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const slugPath = useSlugPath();
  const onLogin = pathname?.endsWith("/login") ?? false;

  const onChangePassword = pathname?.endsWith("/change-password") ?? false;

  useEffect(() => {
    if (status === "anon" && !onLogin) {
      router.replace(`${slugPath("/login")}?next=${encodeURIComponent(pathname || "/")}`);
    }
    // A stale session from another portal (cookies are port-agnostic on the
    // same hostname) must be cleared automatically; otherwise the user is
    // stranded on the "Wrong portal" panel. This tightens realm separation.
    if (status === "wrong-realm") {
      void signOut();
    }
    // Redirect to change-password page when mustChangePassword is true
    if (status === "authed" && user?.mustChangePassword && !onChangePassword && !onLogin) {
      router.replace(slugPath("/change-password"));
    }
  }, [status, pathname, router, onLogin, onChangePassword, user?.mustChangePassword, signOut, slugPath]);

  if (onLogin || onChangePassword) return <>{children}</>;

  if (status === "loading") {
    return (
      <div className="flex h-full items-center justify-center text-xs text-fgdim">
        Loading session…
      </div>
    );
  }

  if (status === "wrong-realm") {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md space-y-3 rounded border border-ink-600 bg-ink-800 p-5 text-sm">
          <div className="font-medium text-fg">Wrong portal</div>
          <div className="text-fgdim">
            You are signed in as <span className="text-fg">{user?.email}</span>{" "}
            (realm <span className="text-fg">{user?.realm}</span>). This portal requires{" "}
            <span className="text-fg">{expectedRealm}</span>.
          </div>
          <button
            onClick={() => void signOut()}
            className="rounded border border-ink-500 px-3 py-1 text-xs hover:bg-ink-700"
          >
            Sign out and switch user
          </button>
        </div>
      </div>
    );
  }

  if (status === "anon") return null;
  return <>{children}</>;
}
