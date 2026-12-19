import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { proxyAccountRequest } from "../lib/api-proxy";

const token = "A".repeat(43);
const originalBackend = process.env.DAILY_NEWS_BACKEND_URL;
const originalMode = process.env.NODE_ENV;
const originalSite = process.env.NEXT_PUBLIC_SITE_URL;
beforeEach(() => {
  process.env.DAILY_NEWS_BACKEND_URL = "http://backend.test:8000/";
  delete process.env.NEXT_PUBLIC_SITE_URL;
});
afterEach(() => {
  if (originalBackend === undefined) delete process.env.DAILY_NEWS_BACKEND_URL;
  else process.env.DAILY_NEWS_BACKEND_URL = originalBackend;
  if (originalMode === undefined)
    Reflect.deleteProperty(process.env, "NODE_ENV");
  else Object.assign(process.env, { NODE_ENV: originalMode });
  if (originalSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSite;
});
function request(
  path: string,
  method = "GET",
  data?: unknown,
  extra: Record<string, string> = {},
) {
  return new Request(`https://dailynews.test/api/v1/${path}`, {
    method,
    headers: {
      Origin: "https://dailynews.test",
      "Content-Type": "application/json",
      ...extra,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}
const unexpectedFetch: typeof fetch = async () => {
  throw new Error("Upstream must not be called");
};

test("registration exchanges bearer for a secure HttpOnly cookie, not browser JSON", async () => {
  Object.assign(process.env, { NODE_ENV: "production" });
  const result = await proxyAccountRequest(
    request("auth/register", "POST", {
      email: "reader@example.test",
      password: "synthetic-test-password",
    }),
    "auth/register",
    async (url, init) => {
      assert.equal(url, "http://backend.test:8000/api/v1/auth/register");
      assert.equal(init?.cache, "no-store");
      assert.equal(init?.redirect, "error");
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      return Response.json(
        { access_token: token, token_type: "bearer", expires_in: 86400 },
        { status: 201 },
      );
    },
  );
  assert.equal(result.status, 201);
  assert.deepEqual(await result.json(), { ok: true });
  assert.match(
    result.headers.get("Set-Cookie")!,
    /HttpOnly; SameSite=Strict; Max-Age=86400; Secure/,
  );
  assert.match(result.headers.get("Cache-Control")!, /no-store/);
});

test("authenticated requests use only our cookie, never client Authorization", async () => {
  const result = await proxyAccountRequest(
    request("me/preferences", "GET", undefined, {
      Cookie: `other=x; daily_news_session=${token}`,
      Authorization: "Bearer untrusted",
    }),
    "me/preferences",
    async (_url, init) => {
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        `Bearer ${token}`,
      );
      assert.equal(new Headers(init?.headers).get("Cookie"), null);
      return Response.json({ status: "pending" });
    },
  );
  assert.deepEqual(await result.json(), { status: "pending" });
  assert.equal(result.headers.get("Vary"), "Cookie");
});

test("voice catalog is an authenticated GET-only route and keeps signed URLs out of caches", async () => {
  const cookie = { Cookie: `daily_news_session=${token}` };
  const catalog = {
    default_voice: "aura-2-antonia-es",
    voices: [{
      id: "aura-2-antonia-es",
      display_name: "Antonia",
      accent: "Argentino",
      description: "Natural, entusiasta y profesional",
      sample_url: "https://audio.test/antonia.mp3?signature=sample",
    }],
  };
  const result = await proxyAccountRequest(
    request("voices", "GET", undefined, cookie),
    "voices",
    async (url, init) => {
      assert.equal(url, "http://backend.test:8000/api/v1/voices");
      assert.equal(init?.method, "GET");
      assert.equal(init?.cache, "no-store");
      assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token}`);
      return Response.json(catalog);
    },
  );
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), catalog);
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
  const noSession = await proxyAccountRequest(request("voices"), "voices", unexpectedFetch);
  assert.equal(noSession.status, 401);
  const notAllowed = await proxyAccountRequest(
    request("voices", "PUT", {}, cookie),
    "voices",
    unexpectedFetch,
  );
  assert.equal(notAllowed.status, 405);
  assert.equal(notAllowed.headers.get("Allow"), "GET");
});

test("missing, malformed, and expired sessions cannot access preferences", async () => {
  assert.equal(
    (
      await proxyAccountRequest(
        request("me/preferences"),
        "me/preferences",
        unexpectedFetch,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await proxyAccountRequest(
        request("me/preferences", "GET", undefined, {
          Cookie: "daily_news_session=bad",
        }),
        "me/preferences",
        unexpectedFetch,
      )
    ).status,
    401,
  );
  const expired = await proxyAccountRequest(
    request("me/preferences", "GET", undefined, {
      Cookie: `daily_news_session=${token}`,
    }),
    "me/preferences",
    async () =>
      Response.json({ error: "invalid_credentials" }, { status: 401 }),
  );
  assert.equal(expired.status, 401);
  assert.match(expired.headers.get("Set-Cookie")!, /Max-Age=0/);
});

test("account profile, bodyless Telegram links and story feedback are proxied", async () => {
  const feedback = { story_id: 42, action: "more" };
  const cases = [
    {
      path: "me",
      method: "GET",
      status: 200,
      output: { preferences: { status: "pending" }, telegram: { connected: false } },
    },
    {
      path: "me/telegram-link",
      method: "POST",
      status: 201,
      output: { deep_link_url: "https://t.me/daily_news_bot?start=link_example" },
    },
    {
      path: "me/feedback",
      method: "POST",
      status: 201,
      input: feedback,
      output: feedback,
    },
  ];
  for (const { path, method, status, input, output } of cases) {
    const req = request(path, method, input, {
      Cookie: `daily_news_session=${token}`,
    });
    if (!input) req.headers.delete("Content-Type");
    const result = await proxyAccountRequest(req, path, async (url, init) => {
      assert.equal(url, `http://backend.test:8000/api/v1/${path}`);
      assert.equal(init?.method, method);
      assert.equal(init?.body, input && JSON.stringify(input));
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), `Bearer ${token}`);
      if (input) assert.equal(headers.get("Content-Type"), "application/json");
      return Response.json(output, { status });
    });
    assert.equal(result.status, status);
    assert.deepEqual(await result.json(), output);
  }
});

test("feedback requires JSON and forwards backend validation errors", async () => {
  const path = "me/feedback";
  const headers = { Cookie: `daily_news_session=${token}` };
  const input = request(path, "POST", {}, headers);
  input.headers.delete("Content-Type");
  const missing = await proxyAccountRequest(input, path, unexpectedFetch);
  assert.equal(missing.status, 415);
  assert.deepEqual(await missing.json(), { error: "expected_json" });

  const result = await proxyAccountRequest(
    request(path, "POST", { action: "less" }, headers),
    path,
    async () => Response.json({ error: "invalid_input" }, { status: 422 }),
  );
  assert.equal(result.status, 422);
  assert.deepEqual(await result.json(), { error: "invalid_input" });
});

test("cross-origin writes and writes without Origin are rejected", async () => {
  for (const origin of ["https://other.test", "null"]) {
    const result = await proxyAccountRequest(
      request("auth/login", "POST", {}, { Origin: origin }),
      "auth/login",
      unexpectedFetch,
    );
    assert.equal(result.status, 403);
  }
  const missing = request("auth/login", "POST", {});
  missing.headers.delete("Origin");
  assert.equal(
    (await proxyAccountRequest(missing, "auth/login", unexpectedFetch)).status,
    403,
  );
  assert.equal(
    (
      await proxyAccountRequest(
        request("auth/logout", "POST", undefined, {
          "Sec-Fetch-Site": "cross-site",
        }),
        "auth/logout",
        unexpectedFetch,
      )
    ).status,
    403,
  );
});

test("browser-facing Host works with Next listening URL and TLS proxies", async () => {
  for (const [origin, host] of [
    ["http://127.0.0.1:3000", "127.0.0.1:3000"],
    ["https://dailynews.cl", "dailynews.cl"],
  ]) {
    const input = new Request("http://localhost:3000/api/v1/auth/logout", {
      method: "POST",
      headers: { Origin: origin, Host: host },
    });
    assert.equal(
      (await proxyAccountRequest(input, "auth/logout", unexpectedFetch)).status,
      200,
    );
  }
});

test("configured public origin works even if the reverse proxy rewrites Host", async () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://dailynews.cl";
  const input = new Request("http://internal:3000/api/v1/auth/logout", {
    method: "POST",
    headers: { Origin: "https://dailynews.cl", Host: "internal:3000" },
  });
  assert.equal(
    (await proxyAccountRequest(input, "auth/logout", unexpectedFetch)).status,
    200,
  );
});

test("untrusted forwarding headers do not authorize an unrelated origin", async () => {
  const input = request("auth/logout", "POST", undefined, {
    Host: "dailynews.test",
    Origin: "https://attacker.test",
    "X-Forwarded-Host": "attacker.test",
    "X-Forwarded-Proto": "https",
  });
  assert.equal(
    (await proxyAccountRequest(input, "auth/logout", unexpectedFetch)).status,
    403,
  );
});

test("logout expires the local cookie without calling the backend", async () => {
  const result = await proxyAccountRequest(
    request("auth/logout", "POST"),
    "auth/logout",
    unexpectedFetch,
  );
  assert.equal(result.status, 200);
  assert.match(
    result.headers.get("Set-Cookie")!,
    /daily_news_session=;.*Max-Age=0/,
  );
});

test("only exact supported paths and methods are proxied", async () => {
  for (const path of [
    "me/preferences/2",
    "me/channel-links",
    "../auth/login",
    "https://other.test",
    "constructor",
    "__proto__",
  ]) {
    assert.equal(
      (
        await proxyAccountRequest(
          request("me/preferences"),
          path,
          unexpectedFetch,
        )
      ).status,
      404,
    );
  }
  const result = await proxyAccountRequest(
    request("me/preferences", "POST", {}),
    "me/preferences",
    unexpectedFetch,
  );
  assert.equal(result.status, 405);
  assert.equal(result.headers.get("Allow"), "GET, PUT");
});

test("JSON content type and maximum input size match the backend", async () => {
  assert.equal(
    (
      await proxyAccountRequest(
        request("auth/login", "POST", {}, { "Content-Type": "text/plain" }),
        "auth/login",
        unexpectedFetch,
      )
    ).status,
    415,
  );
  assert.equal(
    (
      await proxyAccountRequest(
        request("auth/login", "POST", { password: "x".repeat(16384) }),
        "auth/login",
        unexpectedFetch,
      )
    ).status,
    413,
  );
});

test("oversized streams stop reading before buffering the remaining request", async () => {
  for (const contentLength of [undefined, "1"]) {
    let reads = 0;
    let canceled = false;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          reads++;
          controller.enqueue(new Uint8Array(8193));
        },
        cancel() {
          canceled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const headers = new Headers({
      Origin: "https://dailynews.test",
      "Content-Type": "application/json",
    });
    if (contentLength) headers.set("Content-Length", contentLength);
    const init = { method: "POST", headers, body: stream, duplex: "half" };
    const input = new Request(
      "https://dailynews.test/api/v1/auth/register",
      init,
    );
    const result = await proxyAccountRequest(
      input,
      "auth/register",
      unexpectedFetch,
    );
    assert.equal(result.status, 413);
    assert.equal(reads, 2);
    assert.equal(canceled, true);
  }
});

test("declared oversized bodies are rejected without reading", async () => {
  const input = request(
    "auth/login",
    "POST",
    {},
    { "Content-Length": "17000" },
  );
  const result = await proxyAccountRequest(
    input,
    "auth/login",
    unexpectedFetch,
  );
  assert.equal(result.status, 413);
  assert.equal(input.bodyUsed, false);
});

test("backend errors retain status and retry hints without creating a cookie", async () => {
  const conflict = await proxyAccountRequest(
    request("auth/register", "POST", {}),
    "auth/register",
    async () => Response.json({ error: "account_exists" }, { status: 409 }),
  );
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: "account_exists" });
  assert.equal(conflict.headers.get("Set-Cookie"), null);
  const busy = await proxyAccountRequest(
    request("me/edition/audio", "POST", undefined, {
      Cookie: `daily_news_session=${token}`,
    }),
    "me/edition/audio",
    async () =>
      Response.json(
        { error: "edition_generation_busy" },
        { status: 429, headers: { "Retry-After": "30" } },
      ),
  );
  assert.equal(busy.status, 429);
  assert.equal(busy.headers.get("Retry-After"), "30");
});

test("unconfigured, unreachable and malformed upstreams fail safely", async () => {
  delete process.env.DAILY_NEWS_BACKEND_URL;
  assert.equal(
    (
      await proxyAccountRequest(
        request("auth/login", "POST", {}),
        "auth/login",
        unexpectedFetch,
      )
    ).status,
    503,
  );
  process.env.DAILY_NEWS_BACKEND_URL = "http://backend.test";
  const unavailable = await proxyAccountRequest(
    request("auth/login", "POST", {}),
    "auth/login",
    async () => {
      throw new Error("private upstream details");
    },
  );
  assert.equal(unavailable.status, 502);
  assert.deepEqual(await unavailable.json(), { error: "service_unavailable" });
  const invalid = await proxyAccountRequest(
    request("auth/login", "POST", {}),
    "auth/login",
    async () =>
      Response.json({
        access_token: "bad",
        token_type: "bearer",
        expires_in: 0,
      }),
  );
  assert.equal(invalid.status, 502);
  assert.equal(invalid.headers.get("Set-Cookie"), null);
});

test("successful audio responses stream without buffering or forwarding upstream cookies", async () => {
  const payload = { audio_base64: "A".repeat(6 * 1024 * 1024) };
  const upstream = Response.json(payload, {
    headers: { "Set-Cookie": "untrusted=1" },
  });
  const response = await proxyAccountRequest(
    request("me/edition/audio", "POST", undefined, {
      Cookie: `daily_news_session=${token}`,
    }),
    "me/edition/audio",
    async () => upstream,
  );
  assert.equal(response.status, 200);
  assert.equal(upstream.bodyUsed, false);
  assert.equal(response.body, upstream.body);
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.match(response.headers.get("Cache-Control")!, /no-store/);
  assert.deepEqual(await response.json(), payload);
});
