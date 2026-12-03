// While a sign-in is being completed, other requests wait. Otherwise a request
// sent at the same moment could come back with a guest cookie and overwrite
// the signed-in one (most likely in a fresh browser or private window).
let gate: Promise<void> | null = null;
export function holdRequests(until: Promise<unknown>) {
  gate = until.then(() => undefined, () => undefined);
}
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  if (gate && path !== "auth/oauth") await gate;
  const res = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined
        ? {}
        : { "Content-Type": "application/json", "X-NOWRO-Request": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "SERVER_ERROR");
  return data;
}
