/**
 * Push notification registration + handlers.
 *
 * Flow:
 *   1. On login success, request notification permissions.
 *   2. Get Expo push token (works with both APNs on iOS and FCM on Android).
 *   3. POST token to /api/me/push-token with platform + device model.
 *   4. Backend stores in DevicePushToken table, associates with userId.
 *   5. On logout, DELETE /api/me/push-token/:id and unregister locally.
 *
 * Notification types handled:
 *   - order.filled
 *   - order.cancelled
 *   - order.rejected
 *   - price.alert.hit
 *   - position.sl.triggered
 *   - position.tp.triggered
 *   - margin.warning (margin level < 100%)
 *   - margin.callout (margin level < 50%)
 *   - margin.stopout (positions auto-closed)
 *   - deposit.completed
 *   - deposit.failed
 *   - withdrawal.completed
 *   - withdrawal.rejected
 *   - kyc.approved
 *   - kyc.rejected
 *   - kyc.requires_more_docs
 *   - news.published
 *   - announcement.broker
 *
 * Each type has a deep link (e.g. order.filled -> /(app)/positions) and a
 * sound (different sounds for fills vs alerts vs warnings; see app.json plugins).
 */
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { apiPost, apiDelete } from "./api-client";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return null;

  const projectId =
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  if (!projectId) {
    console.warn("[push] EAS projectId not set; cannot get token");
    return null;
  }

  const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });

  if (Platform.OS === "android") {
    // Set up channels for sound categorization.
    await Notifications.setNotificationChannelAsync("order-fills", {
      name: "Order Fills",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "order-filled.wav",
      vibrationPattern: [0, 250, 250, 250],
    });
    await Notifications.setNotificationChannelAsync("price-alerts", {
      name: "Price Alerts",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "price-alert.wav",
    });
    await Notifications.setNotificationChannelAsync("margin-warnings", {
      name: "Margin Warnings",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      vibrationPattern: [0, 500, 500, 500, 500, 500],
    });
    await Notifications.setNotificationChannelAsync("general", {
      name: "General",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  // Register with backend.
  try {
    await apiPost("/api/me/push-token", {
      token: tokenResult.data,
      platform: Platform.OS,
      deviceModel: Device.modelName ?? "unknown",
      appVersion: Constants.expoConfig?.version ?? "0.0.0",
    });
  } catch (e) {
    console.warn("[push] backend registration failed", e);
  }

  return tokenResult.data;
}

export async function unregisterPushNotifications(): Promise<void> {
  try {
    await apiDelete("/api/me/push-token");
  } catch {
    // ignore — local state is the source of truth
  }
}

/**
 * Listen for push taps and deep-link into the appropriate screen.
 * Call once at app root inside a useEffect.
 */
export function attachNotificationTapHandler(navigate: (url: string) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { deepLink?: string } | undefined;
    if (data?.deepLink) navigate(data.deepLink);
  });
  return () => sub.remove();
}
