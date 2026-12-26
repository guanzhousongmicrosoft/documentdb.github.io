/** As people say it: 70 MB */
export function size(bytes: number): string {
  for (const [unit, length] of [["TB", 1e12], ["GB", 1e9], ["MB", 1e6], ["KB", 1e3]] as const) {
    if (bytes >= length) return `${(bytes / length).toLocaleString("en-US", { maximumSignificantDigits: bytes / length < 100 ? 2 : 3 })} ${unit}`;
  }
  return `${bytes.toLocaleString("en-US")} bytes`;
}

/** Our copies ran at 0.7 to 1 GB a minute. Says nothing about less than that. */
export function copyTime(bytes: number): string {
  const [least, most] = [bytes / 1e9, bytes / 0.7e9];
  if (least < 1) return "";
  const hours = (minutes: number) => Math.max(1, Math.round(minutes / 30) / 2);
  const [from, to, unit] = most < 90 ? [Math.round(least), Math.round(most), "minutes"] : [hours(least), hours(most), "hours"];
  return `about ${from === to ? "" : `${from.toLocaleString("en-US")} to `}${to.toLocaleString("en-US")} ${unit}`;
}
