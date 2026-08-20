export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || isNaN(bytes)) return "0 B";
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function formatNumber(num?: number): string {
  if (num === undefined || num === null || isNaN(num)) return "0";
  return new Intl.NumberFormat().format(num);
}

export function formatDateTime(isoOrDate?: string | Date): string {
  if (!isoOrDate) return "-";
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(date.getTime())) return String(isoOrDate);
  return date.toLocaleString();
}
