import { isSignedIn, setSignedIn } from "./account-session";

export type Preferences = {
  status: "pending" | "completed" | "skipped";
  preferred_topics: string[];
  excluded_topics: string[];
  geographic_scope: string | null;
  preferred_duration_minutes: 5 | 10 | 15 | null;
  narration_voice: string;
  delivery_time?: string;
};

export const DEFAULT_DELIVERY_TIME = "08:00";
export type NarrationVoice = {
  id: string;
  display_name: string;
  accent: string;
  description: string;
  sample_url: string | null;
};
export type VoiceCatalog = {
  default_voice: string;
  voices: NarrationVoice[];
};
export type TelegramLinkStatus = {
  connected: boolean;
  chat_id: string | null;
  display_name: string | null;
  verified_at: string | null;
  subscription_status: string | null;
};
export type AccountMe = {
  email: string | null;
  display_name: string | null;
  preferences: Preferences;
  telegram: TelegramLinkStatus;
};
export type TelegramDeepLink = {
  provider: "telegram";
  status: "pending";
  deep_link_url: string;
  expires_at: string;
};
export type FeedbackAction = "more" | "less" | "open" | "click";
export type StoryFeedback = {
  story_id: number;
  action: FeedbackAction;
};
export type Edition = {
  kind: "general" | "personalized";
  fallback_reason: "missing_preferences" | "no_relevant_stories" | null;
  duration_minutes: 5 | 10 | 15;
  stories: {
    title: string;
    outlet: string;
    url: string | null;
    story_id?: number;
  }[];
};
export type AudioEdition = Edition & {
  measured_seconds: number;
  script: string;
  audio_content_type: string;
  audio_base64: string;
};

const errors: Record<string, string> = {
  account_exists:
    "Ya existe una cuenta con este correo. Inicia sesión para continuar.",
  invalid_credentials: "Tu sesión terminó. Vuelve a iniciar sesión.",
  invalid_input:
    "Revisa los datos: hasta 20 temas de 100 caracteres y una duración de 5, 10 o 15 minutos.",
  edition_generation_busy:
    "Estamos preparando otro audio. Espera 30 segundos e inténtalo de nuevo.",
  no_verified_stories:
    "Todavía no hay noticias verificadas para generar un audio. Inténtalo más tarde.",
  edition_generation_failed:
    "No pudimos generar un audio con la duración validada. Vuelve a intentarlo.",
  invalid_origin:
    "No pudimos validar la solicitud. Recarga esta página e inténtalo de nuevo.",
  telegram_not_configured:
    "La conexión con Telegram aún no está disponible. Inténtalo más tarde.",
  story_not_found: "Esta historia ya no está disponible para dar tu opinión.",
};
export class AccountError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(
      errors[code] ??
        "No pudimos conectar con Daily News. Inténtalo de nuevo en unos momentos.",
    );
  }
}

export async function accountRequest<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const isCredentialRequest = path === "auth/login" || path === "auth/register";
  let response: Response;
  try {
    response = await fetch(`/api/v1/${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal,
      headers:
        data === undefined ? undefined : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AccountError(0, "network_error");
  }
  if (response.status === 401 && !isCredentialRequest) setSignedIn(false);
  else if (
    response.ok &&
    (path === "me" || path.startsWith("me/")) &&
    !isSignedIn()
  )
    setSignedIn(true);
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null)
    throw new AccountError(
      response.status,
      result?.error ?? "service_unavailable",
    );
  if (method === "POST") {
    if (isCredentialRequest) setSignedIn(true);
    else if (path === "auth/logout") setSignedIn(false);
  }
  return result;
}

export function fetchVoiceCatalog(signal?: AbortSignal) {
  return accountRequest<VoiceCatalog>("voices", "GET", undefined, signal);
}

export function saveNarrationVoice(voice: string) {
  return accountRequest<Preferences>("me/preferences", "PUT", {
    narration_voice: voice,
  });
}

export function topicTerms(value: string) {
  const terms = [
    ...new Set(
      value
        .split(",")
        .map((term) => term.trim())
        .filter(Boolean),
    ),
  ];
  if (
    terms.length > 20 ||
    terms.some(
      (term) =>
        term.length > 100 ||
        /[\p{Cc}\p{Cs}]/u.test(term) ||
        !/[\p{L}\p{N}]/u.test(term),
    )
  ) {
    throw new AccountError(422, "invalid_input");
  }
  return terms;
}

export function deliveryTimeOrDefault(value?: string) {
  return value || DEFAULT_DELIVERY_TIME;
}

export function questionnairePreferences(form: FormData) {
  return {
    status: "completed",
    preferred_topics: topicTerms(String(form.get("interests"))),
    excluded_topics: topicTerms(String(form.get("exclusions"))),
    geographic_scope: String(form.get("geography")).trim() || null,
    preferred_duration_minutes: Number(form.get("duration")),
    delivery_time: String(form.get("delivery_time") || DEFAULT_DELIVERY_TIME),
  };
}

export function bulletinPreferencesKey(preferences: Preferences) {
  return JSON.stringify({
    status: preferences.status,
    preferred_topics: preferences.preferred_topics,
    excluded_topics: preferences.excluded_topics,
    geographic_scope: preferences.geographic_scope,
    preferred_duration_minutes: preferences.preferred_duration_minutes,
    narration_voice: preferences.narration_voice,
  });
}

export function safeSourceUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function safeTelegramUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.host === "t.me" &&
      url.pathname !== "/" &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function validatedAudioBlob(edition: AudioEdition) {
  const target = edition.duration_minutes * 60;
  if (
    ![5, 10, 15].includes(edition.duration_minutes) ||
    !Number.isFinite(edition.measured_seconds) ||
    Math.abs(edition.measured_seconds - target) > target * 0.05 + 1e-9 ||
    edition.audio_content_type !== "audio/mpeg" ||
    !edition.audio_base64
  ) {
    throw new AccountError(502, "edition_generation_failed");
  }
  try {
    return new Blob(
      [
        Uint8Array.from(atob(edition.audio_base64), (char) =>
          char.charCodeAt(0),
        ),
      ],
      { type: "audio/mpeg" },
    );
  } catch {
    throw new AccountError(502, "edition_generation_failed");
  }
}
