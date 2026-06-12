const DEVICE_ID_STORAGE_KEY = "smp.deviceId";

type DeviceIdStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function randomDeviceId(): string {
  const randomId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `browser-${randomId}`;
}

export function getOrCreateDeviceId(storage: DeviceIdStorage): string {
  try {
    const existing = storage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;

    const next = randomDeviceId();
    storage.setItem(DEVICE_ID_STORAGE_KEY, next);
    return next;
  } catch {
    return randomDeviceId();
  }
}

export function getBrowserDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  return getOrCreateDeviceId(window.localStorage);
}
