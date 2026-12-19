// Only these account-scoped endpoints may reach the backend. The bearer token
// stays in an HttpOnly cookie and is never returned to browser JavaScript.
const routes: Record<string, string[]> = {
  "auth/register": ["POST"],
  "auth/login": ["POST"],
  "auth/logout": ["POST"],
  voices: ["GET"],
  me: ["GET"],
  "me/preferences": ["GET", "PUT"],
  "me/edition": ["GET"],
  "me/edition/audio": ["POST"],
  "me/telegram-link": ["POST"],
  "me/feedback": ["POST"],
};
const cookieName = "daily_news_session";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const maxBodyBytes = 16 * 1024;

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site")
    return false;
  const url = new URL(request.url);
  // Next's request URL can contain its listening hostname instead of the
  // browser-facing Host, including localhost vs 127.0.0.1 in development.
  const host = request.headers.get("host") ?? url.host;
  const origins = new Set([`${url.protocol}//${host}`, `https://${host}`]);
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try {
      origins.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).origin);
    } catch {
      return false;
    }
  }
  return origins.has(origin);
}

async function readLimitedBody(request: Request): Promise<string | Response> {
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return reply({ error: "body_too_large" }, 413);
  }
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        return reply({ error: "body_too_large" }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return reply({ error: "invalid_json" }, 400);
  } finally {
    reader.releaseLock();
  }
}

function reply(data: unknown, status = 200, extra?: HeadersInit) {
  const headers = new Headers(extra);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Vary", "Cookie");
  return Response.json(data, { status, headers });
}

function sessionCookie(token: string, maxAge: number) {
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

export async function proxyAccountRequest(
  request: Request,
  path: string,
  fetcher = fetch,
) {
  const allowed = Object.hasOwn(routes, path) ? routes[path] : undefined;
  if (!allowed) return reply({ error: "not_found" }, 404);
  if (!allowed.includes(request.method)) {
    return reply({ error: "method_not_allowed" }, 405, {
      Allow: allowed.join(", "),
    });
  }
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return reply({ error: "invalid_origin" }, 403);
  }
  if (path === "auth/logout") {
    return reply({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  const isAuth = path.startsWith("auth/");
  const isAudio = path === "me/edition/audio";
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  const token = cookie?.slice(cookieName.length + 1);
  if (!isAuth && (!token || !tokenPattern.test(token))) {
    return reply({ error: "invalid_credentials" }, 401);
  }
  const backendUrl = process.env.DAILY_NEWS_BACKEND_URL;
  if (!backendUrl) return reply({ error: "service_unavailable" }, 503);

  let body: string | undefined;
  if (request.method === "PUT" || isAuth || path === "me/feedback") {
    if (
      request.headers.get("content-type")?.split(";")[0].trim() !==
      "application/json"
    ) {
      return reply({ error: "expected_json" }, 415);
    }
    const content = await readLimitedBody(request);
    if (content instanceof Response) return content;
    body = content;
  }
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (!isAuth) headers.Authorization = `Bearer ${token}`;
    const upstream = await fetcher(
      `${backendUrl.replace(/\/$/, "")}/api/v1/${path}`,
      {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(isAudio ? 285000 : 15000),
        ]),
      },
    );
    if (isAudio && upstream.ok) {
      const mimeType = upstream.headers.get("content-type")?.split(";")[0];
      if (mimeType !== "application/json" || !upstream.body) {
        return reply({ error: "service_unavailable" }, 502);
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          Vary: "Cookie",
        },
      });
    }
    const data = await upstream.json();
    if (isAuth && upstream.ok) {
      if (
        !tokenPattern.test(data.access_token) ||
        data.token_type !== "bearer" ||
        !Number.isFinite(data.expires_in) ||
        data.expires_in <= 0
      ) {
        return reply({ error: "service_unavailable" }, 502);
      }
      return reply({ ok: true }, upstream.status, {
        "Set-Cookie": sessionCookie(
          data.access_token,
          Math.min(Math.floor(data.expires_in), 86400),
        ),
      });
    }
    const responseHeaders = new Headers();
    if (upstream.status === 401 && !isAuth)
      responseHeaders.set("Set-Cookie", sessionCookie("", 0));
    const retryAfter = upstream.headers.get("Retry-After");
    if (retryAfter) responseHeaders.set("Retry-After", retryAfter);
    return reply(data, upstream.status, responseHeaders);
  } catch {
    return reply({ error: "service_unavailable" }, 502);
  }
}
