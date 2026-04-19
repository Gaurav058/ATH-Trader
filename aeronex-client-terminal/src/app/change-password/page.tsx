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
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-800 p-8 shadow-xl">
        <h1 className="mb-2 text-xl font-semibold text-fg">Change Your Password</h1>
        <p className="mb-6 text-sm text-fgdim">
          Your password was recently reset by an administrator. Please set a new password to continue.
        </p>

        {success ? (
          <div className="rounded bg-green-900/40 border border-green-700 p-4 text-green-300 text-sm">
            Password changed successfully. Redirecting to dashboard...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="current-password" className="mb-1 block text-xs font-medium text-fgdim">
                Current / Temporary Password
              </label>
              <input
                id="current-password"
                type="password"
                title="Current or temporary password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full rounded border border-ink-600 bg-ink-700 px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none"
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="new-password" className="mb-1 block text-xs font-medium text-fgdim">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                title="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                className="w-full rounded border border-ink-600 bg-ink-700 px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className="mb-1 block text-xs font-medium text-fgdim">
                Confirm New Password
              </label>
              <input
                id="confirm-password"
                type="password"
                title="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className="w-full rounded border border-ink-600 bg-ink-700 px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded bg-red-900/40 border border-red-700 p-3 text-red-300 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-accent px-4 py-2 text-sm font-medium text-bg hover:bg-accent/90 disabled:opacity-50"
            >
              {loading ? "Changing..." : "Change Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
