# Mobile Push Notifications Spec

## Channel taxonomy

| Channel | Use case | Sound | Priority |
|---|---|---|---|
| `order-fills` | Market/limit/stop order filled | `order-filled.wav` (subtle chime) | HIGH |
| `price-alerts` | User-set price alert hit | `price-alert.wav` (rising tone) | HIGH |
| `margin-warnings` | Margin level dropping | system default + repeating vibration | MAX |
| `position-events` | SL/TP triggered, position closed | `order-filled.wav` | DEFAULT |
| `money` | Deposit / withdrawal status | default | DEFAULT |
| `kyc` | KYC approved/rejected/requires more | default | DEFAULT |
| `news` | Market news + announcements | none (silent) | LOW |
| `system` | Maintenance, agreement updates | none | LOW |

Users can disable individual channels in `(app)/settings/notifications.tsx`. Backend respects per-user channel preferences via a join on `NotificationPreference` table.

## Notification types (all 16)

```typescript
type NotificationType =
  | "order.filled"
  | "order.cancelled"
  | "order.rejected"
  | "price.alert.hit"
  | "position.sl.triggered"
  | "position.tp.triggered"
  | "position.closed"
  | "margin.warning"          // < 100%
  | "margin.callout"          // < 50%
  | "margin.stopout"          // positions auto-closed
  | "deposit.completed"
  | "deposit.failed"
  | "withdrawal.completed"
  | "withdrawal.rejected"
  | "kyc.approved"
  | "kyc.rejected"
  | "kyc.requires_more_docs"
  | "news.published"
  | "announcement.broker"
  | "system.maintenance";
```

## Each notification carries:
```typescript
type PushPayload = {
  title: string;                // localized, max 60 chars
  body: string;                 // localized, max 240 chars
  data: {
    type: NotificationType;
    deepLink: string;           // e.g. /(app)/positions, /(app)/chart/EURUSD
    entityId?: string;          // order id, position id, etc.
    expiresAt?: string;         // notifications that go stale
  };
  channelId: string;            // matches taxonomy above
  sound?: string;
  badge?: number;
};
```

## Backend changes required

### New Prisma models

```prisma
model DevicePushToken {
  id           String   @id @default(cuid())
  userId       String
  user         User     @relation(fields: [userId], references: [id])
  token        String   @unique
  platform     String   // "ios" | "android"
  deviceModel  String
  appVersion   String
  registeredAt DateTime @default(now())
  lastUsedAt   DateTime @default(now())
  revokedAt    DateTime?

  @@index([userId, revokedAt])
}

model NotificationPreference {
  id         String   @id @default(cuid())
  userId     String   @unique
  user       User     @relation(fields: [userId], references: [id])
  prefs      Json     // map of channelId -> boolean
  updatedAt  DateTime @default(now())
}

model PushQueue {
  id           String   @id @default(cuid())
  userId       String
  type         String
  payload      Json
  status       String   // "pending" | "sent" | "failed" | "skipped_pref"
  attempts     Int      @default(0)
  scheduledAt  DateTime @default(now())
  sentAt       DateTime?
  errorMessage String?

  @@index([status, scheduledAt])
}
```

### New endpoints
- `POST /api/me/push-token` — register
- `DELETE /api/me/push-token` — unregister current device's tokens for this user
- `GET /api/me/notification-prefs`
- `PATCH /api/me/notification-prefs`

### Outbox worker
A Vercel Cron job runs every minute:
1. Pulls up to 100 `PushQueue` rows with `status = pending` and `scheduledAt <= now`
2. Groups by user
3. Looks up each user's enabled tokens + preferences
4. POSTs batched to `https://exp.host/--/api/v2/push/send`
5. Updates row status based on response
6. On Apple/Google "device not registered" → mark token revoked

### Trigger hooks
Existing systems write into `PushQueue` instead of (or in addition to) sending email:
- Order fill handler → `order.filled`
- Margin engine → `margin.warning`, `margin.callout`, `margin.stopout`
- KYC review handler → `kyc.approved` etc.
- Deposit/withdrawal status changes → `deposit.completed` etc.
- News publisher → `news.published`
- Price alert engine (new) → polls quote stream, fires when threshold crossed

## Quiet hours (user preference)

Users can set quiet hours (e.g. 22:00–07:00 local time). During quiet hours:
- HIGH and below notifications are silenced (badge still increments)
- MAX (margin callout / stopout) bypasses — these are existential events

## Apple-specific compliance

App Store reviewers will reject if:
- Notification permission requested without explanation → use rationale screen
- Push used for ads → must declare in App Privacy
- Push sent to inactive user (60+ days) → must allow easy disable

Resolved by:
- Rationale screen on first request
- No advertising notifications (we don't have any)
- Settings → Notifications easily reachable from Profile tab

## Android-specific

- Notification channels (which we set up in `push.ts`) are required since Android O
- Importance levels map to user-controllable sound + vibration settings
- Notification icons must be monochrome white-on-transparent (configured in app.json)
