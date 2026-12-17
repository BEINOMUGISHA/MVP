export const OTA_CHECK_COOLDOWN_MS = 6 * 60 * 60 * 1000;
export const OTA_RETRY_COOLDOWN_MS = 30 * 1000;

export function shouldCheckOTA(lastCheckAt: number | null, now: number): boolean {
  return lastCheckAt === null || now - lastCheckAt >= OTA_CHECK_COOLDOWN_MS;
}
