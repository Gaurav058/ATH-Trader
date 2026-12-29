"use client";

import React from "react";
import { apiPost } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";

/**
 * /change-password
 *
 * Displayed when a user logs in with mustChangePassword: true
 * (i.e., after a broker-initiated password reset).
 * The user MUST change their password before accessing the rest of the app.
 */
export default function ChangePasswordPage() {
  const router = useRouter();
  const { refresh } = useSession();
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [success, setSuccess] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    if (currentPassword === newPassword) {
      setError("New password must be different from your current password.");
      return;
    }

    setLoading(true);
    try {
      await apiPost("/api/me/change-password", { currentPassword, newPassword });
      await refresh();
      setSuccess(true);
      // Redirect to dashboard after a brief success message
      setTimeout(() => router.replace("/"), 1200);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message ?? "Failed to change password.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-ink-900 p-4 md:p-6">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-line/80 bg-ink-800/82 p-7 shadow-[0_0_48px_rgba(8, 123, 255,0.10)] backdrop-blur-sm panel-glow">
        <div className="mb-2 flex flex-col items-center text-center">
          <div className="text-xl font-bold text-fg">Change Your Password</div>
          <p className="mt-1 text-xs text-muted">
            Your password was recently reset by an administrator. Please set a new password to continue.
          </p>
        </div>

        {success ? (
          <div className="rounded border border-good/40 bg-good/10 px-3 py-2 text-sm text-good">
            Password changed successfully. Redirecting to dashboard...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              Current / Temporary Password
              <input
                type="password"
                title="Current or temporary password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium"
                autoFocus
              />
            </label>

            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              New Password
              <input
                type="password"
                title="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium"
              />
            </label>

            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              Confirm New Password
              <input
                type="password"
                title="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium"
              />
            </label>

            {error && (
              <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:opacity-50"
            >
              {loading ? "Changing..." : "Change Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
