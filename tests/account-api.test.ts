import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accountRequest,
  AccountError,
  AudioEdition,
  fetchVoiceCatalog,
  safeSourceUrl,
  safeTelegramUrl,
  saveNarrationVoice,
  topicTerms,
  validatedAudioBlob,
} from "../lib/account-api";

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
