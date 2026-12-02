/**
 * Format a byte count into a human-readable string (KB, MB, GB, TB).
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 MB';
  }

  const kb = 1024;
  const mb = kb * 1024;
  const gb = mb * 1024;
  const tb = gb * 1024;

  if (bytes >= 1000 * gb) {
    return `${(bytes / tb).toFixed(decimals === 1 ? 2 : decimals)} TB`;
  }
  if (bytes >= gb) {
    return `${(bytes / gb).toFixed(decimals === 1 ? 2 : decimals)} GB`;
  }
  if (bytes >= mb) {
    return `${(bytes / mb).toFixed(decimals)} MB`;
  }
  if (bytes >= kb) {
    return `${Math.round(bytes / kb)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

/**
 * Format duration in seconds to MM:SS.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
