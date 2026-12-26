import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accountRequest,
  AccountError,
  AccountMe,
  AudioEdition,
  bulletinPreferencesKey,
  deliveryTimeOrDefault,
  fetchVoiceCatalog,
  Preferences,
  questionnairePreferences,
  safeSourceUrl,
  safeTelegramUrl,
  saveNarrationVoice,
  topicTerms,
  validatedAudioBlob,
} from "../lib/account-api";
import { isSignedIn, subscribeToSession } from "../lib/account-session";

test("topic lists trim, deduplicate and enforce the API term limits", () => {
  assert.deepEqual(topicTerms(" Economía, cultura, Economía, , ciencia "), [
    "Economía",
    "cultura",
    "ciencia",
  ]);
  assert.deepEqual(topicTerms("  "), []);
  for (const value of [
    "x".repeat(101),
    Array.from({ length: 21 }, (_, i) => `tema ${i}`).join(","),
    "$$$",
    "noticia\n",
  ]) {
    // Newlines at the ends are stripped, as on the backend.
    if (value === "noticia\n") assert.deepEqual(topicTerms(value), ["noticia"]);
    else assert.throws(() => topicTerms(value), AccountError);
  }
  assert.throws(() => topicTerms("eco\nnomía"), AccountError);
});

test("the preferences form adds a 24-hour delivery time to its PUT payload", async (t) => {
  const form = new FormData();
  form.set("interests", "Cultura");
  form.set("exclusions", "");
  form.set("geography", "Chile");
  form.set("duration", "10");
  assert.equal(questionnairePreferences(form).delivery_time, "08:00");
  form.set("delivery_time", "");
  assert.equal(questionnairePreferences(form).delivery_time, "08:00");
  form.set("delivery_time", "19:45");
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "/api/v1/me/preferences");
    assert.equal(options.method, "PUT");
    assert.deepEqual(JSON.parse(String(options.body)), {
      status: "completed",
      preferred_topics: ["Cultura"],
      excluded_topics: [],
      geographic_scope: "Chile",
      preferred_duration_minutes: 10,
      delivery_time: "19:45",
    });
    return Response.json(JSON.parse(String(options.body)));
  });
  const saved = await accountRequest<Preferences>("me/preferences", "PUT", questionnairePreferences(form));
  assert.equal(deliveryTimeOrDefault(saved.delivery_time), "19:45");

  form.set("delivery_time", "24:00");
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "invalid_input" }, { status: 422 }),
  );
  await assert.rejects(
    accountRequest("me/preferences", "PUT", questionnairePreferences(form)),
    { status: 422, code: "invalid_input" },
  );
});

test("the dashboard and form show the saved time or default when the API omits it", async (t) => {
  const preferences: Preferences = {
    status: "completed",
    preferred_topics: [],
    excluded_topics: [],
    geographic_scope: null,
    preferred_duration_minutes: null,
    narration_voice: "aura-2-antonia-es",
  };
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "/api/v1/me");
    return Response.json({ preferences });
  });
  const { preferences: legacy } = await accountRequest<AccountMe>("me");
  assert.equal(deliveryTimeOrDefault(legacy.delivery_time), "08:00");
  assert.equal(deliveryTimeOrDefault(""), "08:00");
  preferences.delivery_time = "06:05";
  const { preferences: saved } = await accountRequest<AccountMe>("me");
  assert.equal(deliveryTimeOrDefault(saved.delivery_time), "06:05");
});

test("the bulletin key ignores delivery time but tracks preferences that affect the bulletin", () => {
  const preferences: Preferences = {
    status: "completed",
    preferred_topics: ["Cultura"],
    excluded_topics: [],
    geographic_scope: null,
    preferred_duration_minutes: 10,
    narration_voice: "aura-2-antonia-es",
    delivery_time: "19:45",
  };
  const key = bulletinPreferencesKey(preferences);
  for (const delivery_time of ["06:05", "08:00", undefined]) {
    assert.equal(bulletinPreferencesKey({ ...preferences, delivery_time }), key);
  }
  const changes: Partial<Preferences>[] = [
    { status: "skipped" },
    { preferred_topics: ["Economía"] },
    { excluded_topics: ["Deportes"] },
    { geographic_scope: "Chile" },
    { preferred_duration_minutes: 5 },
    { narration_voice: "aura-2-celeste-es" },
  ];
  for (const change of changes) {
    assert.notEqual(bulletinPreferencesKey({ ...preferences, ...change }), key);
  }
});

test("the catalog fetch is abortable and a voice save sends only narration_voice", async (t) => {
  const voice = "aura-2-antonia-es";
  const signal = new AbortController().signal;
  const catalog = {
    default_voice: voice,
    voices: [{
      id: voice,
      display_name: "Antonia",
      accent: "Argentino",
      description: "Natural, entusiasta y profesional",
      sample_url: null,
    }],
  };
  const preferences = {
    status: "pending",
    preferred_topics: [],
    excluded_topics: [],
    geographic_scope: null,
    preferred_duration_minutes: null,
    narration_voice: voice,
  };
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "/api/v1/voices");
    assert.equal(options.method, "GET");
    assert.equal(options.signal, signal);
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    assert.equal(options.body, undefined);
    return Response.json(catalog);
  });
  assert.deepEqual(await fetchVoiceCatalog(signal), catalog);

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "/api/v1/me/preferences");
    assert.equal(options.method, "PUT");
    assert.deepEqual(JSON.parse(String(options.body)), { narration_voice: voice });
    return Response.json(preferences);
  });
  assert.deepEqual(await saveNarrationVoice(voice), preferences);
});

test("source links accept only original HTTP(S) links without credentials", () => {
  assert.equal(
    safeSourceUrl("https://medio.cl/noticia?id=1"),
    "https://medio.cl/noticia?id=1",
  );
  for (const value of [
    null,
    "javascript:alert(1)",
    "data:text/html,no",
    "/local",
    "https://user:pass@medio.cl",
  ])
    assert.equal(safeSourceUrl(value), null);
});

test("Telegram links require HTTPS, the exact t.me origin and no credentials", () => {
  const deepLink = "https://t.me/daily_news_bot?start=link_example";
  assert.equal(safeTelegramUrl(deepLink), deepLink);
  for (const value of [
    undefined,
    null,
    "",
    "http://t.me/bot",
    "//t.me/bot",
    "https://telegram.me/bot",
    "https://t.me.example.test/bot",
    "https://t.me@example.test/bot",
    "https://user:pass@t.me/bot",
    "https://t.me:8443/bot",
    "https://t.me/",
    "blob:https://t.me/bot",
    "javascript:alert(1)",
  ]) {
    assert.equal(safeTelegramUrl(value), null);
  }
});

test("Telegram configuration and missing stories have localized errors", () => {
  assert.match(
    new AccountError(503, "telegram_not_configured").message,
    /conexión con Telegram aún no está disponible/,
  );
  assert.match(
    new AccountError(404, "story_not_found").message,
    /Esta historia ya no está disponible/,
  );
});

function audioEdition(overrides: Partial<AudioEdition> = {}): AudioEdition {
  return {
    kind: "personalized",
    fallback_reason: null,
    duration_minutes: 5,
    stories: [],
    script: "Noticias",
    measured_seconds: 300,
    audio_content_type: "audio/mpeg",
    audio_base64: btoa("synthetic audio"),
    ...overrides,
  };
}
test("audio is playable only after positive measured duration within 5%", async () => {
  for (const minutes of [5, 10, 15] as const) {
    const blob = validatedAudioBlob(
      audioEdition({
        duration_minutes: minutes,
        measured_seconds: minutes * 60 * 1.05,
      }),
    );
    assert.equal(blob.type, "audio/mpeg");
    assert.equal(await blob.text(), "synthetic audio");
  }
  for (const overrides of [
    { measured_seconds: 316 },
    { measured_seconds: 284 },
    { measured_seconds: 0 },
    { measured_seconds: NaN },
    { measured_seconds: Infinity },
    { audio_content_type: "text/html" },
    { audio_base64: "" },
    { audio_base64: "!!!" },
  ]) {
    assert.throws(
      () => validatedAudioBlob(audioEdition(overrides)),
      AccountError,
    );
  }
});

test("client uses same-origin cookies, handles translated errors and offline failures", async (t) => {
  const calls: RequestInit[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(url, "/api/v1/me/preferences");
      calls.push(options);
      return Response.json({ status: "completed" });
    },
  );
  await accountRequest("me/preferences", "PUT", { status: "completed" });
  assert.equal(calls[0].credentials, "same-origin");
  assert.equal(calls[0].cache, "no-store");
  assert.equal(calls[0].body, '{"status":"completed"}');
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "account_exists" }, { status: 409 }),
  );
  await assert.rejects(
    accountRequest("auth/register", "POST", {}),
    /Ya existe una cuenta/,
  );
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("offline");
  });
  await assert.rejects(accountRequest("me/preferences"), /No pudimos conectar/);
});

test("account responses persist only a UI flag and notify same-tab and cross-tab subscribers", async (t) => {
  const key = "daily-news:signed-in";
  const data = new Map<string, string>();
  const localStorage = {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
    removeItem: (name: string) => data.delete(name),
  };
  const browser = Object.assign(new EventTarget(), { localStorage });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));

  const changes: boolean[] = [];
  const unsubscribe = subscribeToSession(() => changes.push(isSignedIn()));
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ email: "demo@example.com" }),
  );

  assert.equal(isSignedIn(), false);
  await accountRequest("auth/login", "POST", {});
  assert.deepEqual([...data], [[key, "1"]]);
  assert.deepEqual(changes, [true]);

  request.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  for (const path of ["auth/login", "auth/register"]) {
    await assert.rejects(accountRequest(path, "POST", {}), { status: 401 });
    assert.equal(isSignedIn(), true);
  }
  assert.deepEqual(changes, [true]);
  await assert.rejects(accountRequest("me/preferences"), { status: 401 });
  assert.equal(data.has(key), false);

  request.mock.mockImplementation(async () => Response.json({ email: "demo@example.com" }));
  await accountRequest("auth/register", "POST", {});
  assert.deepEqual([...data], [[key, "1"]]);

  request.mock.mockImplementation(async () => Response.json({}, { status: 503 }));
  await assert.rejects(accountRequest("auth/logout", "POST"), { status: 503 });
  assert.equal(isSignedIn(), true);

  request.mock.mockImplementation(async () => Response.json({ ok: true }));
  await accountRequest("auth/logout", "POST");
  assert.equal(data.has(key), false);

  data.set(key, "1");
  browser.dispatchEvent(Object.assign(new Event("storage"), { key, storageArea: localStorage }));
  data.clear();
  browser.dispatchEvent(Object.assign(new Event("storage"), { key: null, storageArea: localStorage }));
  unsubscribe();
  browser.dispatchEvent(Object.assign(new Event("storage"), { key, storageArea: localStorage }));
  assert.deepEqual(changes, [true, false, true, false, true, false]);
});

test("successful profile and preferences requests restore a missing session flag", async (t) => {
  const data = new Map<string, string>();
  const localStorage = {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
  };
  const browser = Object.assign(new EventTarget(), { localStorage });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));

  const request = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.ok(url === "/api/v1/me/preferences" || url === "/api/v1/me");
    return Response.json({ status: "completed" });
  });

  assert.equal(isSignedIn(), false);
  await accountRequest("me/preferences");
  assert.equal(isSignedIn(), true);
  assert.deepEqual([...data], [["daily-news:signed-in", "1"]]);

  data.clear();
  assert.equal(isSignedIn(), false);
  await accountRequest("me");
  assert.deepEqual(request.mock.calls.map(({ arguments: [url] }) => url), [
    "/api/v1/me/preferences",
    "/api/v1/me",
  ]);
  assert.deepEqual([...data], [["daily-news:signed-in", "1"]]);
});
