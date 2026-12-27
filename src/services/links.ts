/** Parameters that only tell a site where a visitor came from. */
const trackers = new Set([
  "fbclid", "gclid", "gbraid", "wbraid", "dclid", "msclkid", "yclid", "twclid", "ttclid", "igshid", "igsh",
  "mc_cid", "mc_eid", "mkt_tok", "_hsenc", "_hsmi", "vero_id", "oly_anon_id", "oly_enc_id", "srsltid",
]);

const isTracker = (parameter: string) => {
  const name = parameter.split("=", 1)[0].toLowerCase();
  return name.startsWith("utm_") || trackers.has(name);
};

/** The link without tracking parameters, or `null` when it has none. The rest stays exactly as copied. */
export function withoutTracking(link: string): string | null {
  const text = link.trim();
  const end = text.includes("#") ? text.indexOf("#") : text.length;
  const start = text.indexOf("?");
  if (start < 0 || start > end) return null;
  const parameters = text.slice(start + 1, end).split("&");
  const kept = parameters.filter((parameter) => !isTracker(parameter));
  if (kept.length === parameters.length) return null;
  return text.slice(0, start) + (kept.length > 0 ? `?${kept.join("&")}` : "") + text.slice(end);
}
