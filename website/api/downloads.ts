type Release = { assets: { name: string; download_count: number }[] };

/** Downloads made while testing the links in December 2026. They are not visitors, so they do not count. */
const testDownloads = 12;

/** How often the installers were downloaded, as counted by GitHub. */
export async function countDownloads(): Promise<number> {
  const answer = await fetch("https://api.github.com/repos/adityadhanshetti/Recollo/releases?per_page=100", {
    headers: { accept: "application/vnd.github+json", "user-agent": "recollo-website" },
    signal: AbortSignal.timeout(6000),
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
  const releases = (await answer.json()) as Release[];
  const all = releases.flatMap(({ assets }) => assets).filter(({ name }) => name.endsWith("-setup.exe"));
  return Math.max(0, all.reduce((sum, { download_count }) => sum + download_count, 0) - testDownloads);
}

/** Vercel runs this at /api/downloads. Visitors ask this site, never GitHub, and Vercel keeps the answer for ten minutes. */
export async function GET(): Promise<Response> {
  try {
    return Response.json({ downloads: await countDownloads() }, { headers: { "cache-control": "public, max-age=0, s-maxage=600, stale-while-revalidate=86400" } });
  } catch {
    return Response.json({ downloads: null }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
