/** An answer that no browser keeps. */
export const say = (body: Record<string, string | number>, status: number, more: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...more } });
