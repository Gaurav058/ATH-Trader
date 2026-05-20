# Patch 02 — INFRA-P2-02 — Email Drafts filter follows row after action

**File:** `aeronex-infraos/src/app/operations/email-drafts/page.tsx`

**Problem:** When the operator clicks "Mark Sent" (or "Archive" / "Reopen"),
the row disappears from view because the filter stays on `PENDING`. Operators
think the action failed when it actually succeeded; the row is just hidden.

**Fix:** After a successful action, auto-switch the status filter to the new
destination so the operator can see where the row went. Also clear the selection
because the row is no longer in the current view.

---

## Step 1 — Replace the `act` function

Find this block around line 99:

```ts
  async function act(action: "send" | "archive" | "reopen") {
    if (!selected) return;
    setBusy(action);
    setErr(null);
    try {
      await apiPatch(`/api/email-drafts/${selected.id}`, { action });
      setBump((b) => b + 1);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }
```

Replace it with:

```ts
  // Map each action to the status filter it should land on.
  // "send" → SENT (so the operator can confirm the row moved correctly)
  // "archive" → ARCHIVED
  // "reopen" → PENDING (the action only makes sense from SENT/ARCHIVED)
  const FILTER_AFTER: Record<"send" | "archive" | "reopen", DraftStatus> = {
    send: "SENT",
    archive: "ARCHIVED",
    reopen: "PENDING",
  };

  async function act(action: "send" | "archive" | "reopen") {
    if (!selected) return;
    setBusy(action);
    setErr(null);
    try {
      await apiPatch(`/api/email-drafts/${selected.id}`, { action });
      // Move the filter to follow the row to its new bucket, clear the
      // selection (the row is no longer in PENDING), and trigger a refetch.
      setStatusFilter(FILTER_AFTER[action]);
      setSelectedId(null);
      setBump((b) => b + 1);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }
```

## Verification

1. Open `/operations/email-drafts` on InfraOS.
2. Filter is on `PENDING` by default. Select a draft.
3. Click "Mark Sent". The status filter chip should switch to `SENT` and the
   row should appear in the new list with `sentAt` populated.
4. Click "Reopen" on the same row. Filter snaps back to `PENDING`; row reappears.
5. Click "Archive". Filter snaps to `ARCHIVED`; row appears with no `sentAt`.

No backend change required — `PATCH /api/email-drafts/[id]` is already correct.
