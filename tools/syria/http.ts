/** Fetch helpers for the Syria build: a timeout, a couple of retries, and keys kept out of errors. */

/** Names of env vars that hold keys; their values are scrubbed from every error message. */
export const KEY_VARS = ["COMTRADE_KEY", "CF_RADAR_TOKEN"] as const;

export function scrub(text: string, env: Record<string, string | undefined> = process.env): string {
  let out = text;
  for (const k of KEY_VARS) {
    const v = env[k];
    if (v) out = out.split(v).join(`<${k}>`);
  }
  return out;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A non-2xx answer, with its status, so a feed can tell "not published yet" (404) from a failure. */
export class HttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * GETs a URL. Retries twice on network errors, 429 and 5xx (waiting 2s, then 6s); any other non-2xx
 * status fails at once, as an HttpError. The error names the host and path, never the query string,
 * so a key in the URL can't leak.
 */
async function get(url: string, headers: Record<string, string>, timeoutMs: number): Promise<Response> {
  const host = new URL(url).host + new URL(url).pathname;
  let last: Error = new Error(`no answer from ${host}`);
  for (const wait of [0, 2000, 6000]) {
    if (wait) await sleep(wait);
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return res;
      last = new HttpError(`HTTP ${res.status} from ${host}: ${scrub((await res.text()).slice(0, 160))}`, res.status);
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) {
      last = new Error(`${(e as Error).name} from ${host}: ${scrub((e as Error & { cause?: { code?: string } }).cause?.code ?? (e as Error).message)}`);
    }
  }
  throw last;
}

/** GETs a URL as text (see get). */
export async function getText(url: string, headers: Record<string, string> = {}, timeoutMs = 120_000): Promise<string> {
  return (await get(url, headers, timeoutMs)).text();
}

/** GETs a URL as bytes, for files such as spreadsheets (see get). */
export async function getBytes(url: string, headers: Record<string, string> = {}, timeoutMs = 120_000): Promise<Buffer> {
  return Buffer.from(await (await get(url, headers, timeoutMs)).arrayBuffer());
}

export async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  return JSON.parse(await getText(url, headers)) as T;
}

/** Resolves an HDX dataset's resource download URLs by file name (never hard-coded: they change). */
export async function hdxResources(dataset: string): Promise<{ name: string; url: string }[]> {
  const j = await getJson<{ result: { resources: { name: string; url: string }[] } }>(
    `https://data.humdata.org/api/3/action/package_show?id=${encodeURIComponent(dataset)}`,
  );
  return j.result.resources.map((r) => ({ name: r.name, url: r.url }));
}

export async function hdxCsv(dataset: string, match: RegExp): Promise<string> {
  const res = (await hdxResources(dataset)).find((r) => match.test(r.url) || match.test(r.name));
  if (!res) throw new Error(`no resource matching ${match} in HDX dataset ${dataset}`);
  return getText(res.url);
}
