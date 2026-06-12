export function shouldClearSessionAfterRefreshError(error: unknown): boolean {
  if (
    error &&
    typeof error === "object" &&
    "statusCode" in error &&
    "code" in error
  ) {
    const apiError = error as { statusCode: number; code: string };
    return apiError.statusCode !== 0 && apiError.code !== "NETWORK_ERROR";
  }

  return true;
}
