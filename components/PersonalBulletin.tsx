"use client";

import { useEffect, useRef, useState } from "react";
import {
  AccountError,
  accountRequest,
  AudioEdition,
  Edition,
  FeedbackAction,
  safeSourceUrl,
  StoryFeedback,
  validatedAudioBlob,
} from "@/lib/account-api";

const feedbackOptions = [
  { action: "more", label: "Más como esto" },
  { action: "less", label: "Menos de esto" },
] as const satisfies ReadonlyArray<{ action: FeedbackAction; label: string }>;

type StoryFeedbackAction = (typeof feedbackOptions)[number]["action"];
type FeedbackState = {
  action?: StoryFeedbackAction;
  pending?: boolean;
  error?: string;
};

export default function PersonalBulletin({
  onExpired,
}: {
  onExpired: () => void;
}) {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [audio, setAudio] = useState<{
    url: string;
    edition: AudioEdition;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<Record<number, FeedbackState>>({});
  const [retry, setRetry] = useState(0);
  const audioRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    accountRequest<Edition>("me/edition", "GET", undefined, controller.signal)
      .then(setEdition)
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof AccountError && error.status === 401) onExpired();
        else setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      audioRequest.current?.abort();
    };
  }, [onExpired, retry]);
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio.url);
    },
    [audio],
  );

  async function generate() {
    const controller = new AbortController();
    audioRequest.current = controller;
    setGenerating(true);
    setError("");
    setAudio(null);
    try {
      const result = await accountRequest<AudioEdition>(
        "me/edition/audio",
        "POST",
        undefined,
        controller.signal,
      );
      const blob = validatedAudioBlob(result);
      if (controller.signal.aborted) return;
      setAudio({ url: URL.createObjectURL(blob), edition: result });
      setEdition(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof AccountError && error.status === 401) onExpired();
      else
        setError(
          error instanceof Error
            ? error.message
            : "No pudimos generar tu audio.",
        );
    } finally {
      if (!controller.signal.aborted) setGenerating(false);
    }
  }
  async function sendFeedback(storyId: number, action: StoryFeedbackAction) {
    const previous = feedback[storyId];
    if (previous?.pending || previous?.action === action) return;
    setFeedback((current) => ({
      ...current,
      [storyId]: { action: previous?.action, pending: true },
    }));
    try {
      await accountRequest<StoryFeedback>("me/feedback", "POST", {
        story_id: storyId,
        action,
      } satisfies StoryFeedback);
      setFeedback((current) => ({ ...current, [storyId]: { action } }));
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) onExpired();
      else
        setFeedback((current) => ({
          ...current,
          [storyId]: {
            action: previous?.action,
            error:
              error instanceof AccountError && error.code !== "invalid_input"
                ? error.message
                : "No pudimos guardar tu opinión. Inténtalo de nuevo.",
          },
        }));
    }
  }
  return (
    <section
      aria-labelledby="bulletin-heading"
      aria-busy={loading || generating}
      className="min-w-0 border-t border-ink/20 pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10"
    >
      <p className="label-caps text-xs text-rust">Tu selección de hoy</p>
      <h2
        id="bulletin-heading"
        className="mt-3 font-serif text-3xl font-semibold"
      >
        {edition?.kind === "personalized"
          ? "Las noticias que van contigo."
          : "Tu próximo boletín."}
      </h2>
      {loading && (
        <p role="status" className="mt-6 text-ink/70">
          Buscando noticias verificadas…
        </p>
      )}
      {error && (
        <div className="mt-5">
          <p role="alert" className="account-error">
            {error}
          </p>
          {!edition && (
            <button
              className="account-link mt-3 text-sm"
              onClick={() => {
                setError("");
                setLoading(true);
                setRetry(retry + 1);
              }}
            >
              Volver a intentar
            </button>
          )}
        </div>
      )}
      {edition && (
        <>
          <div className="mt-6 bg-teal p-6 text-paper sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="label-caps text-xs text-paper/80">
                {edition.kind === "general"
                  ? "Edición general"
                  : "Edición personalizada"}
              </span>
              <span className="font-serif text-xl">
                {edition.duration_minutes} min
              </span>
            </div>
            {edition.kind === "general" && (
              <p className="mt-4 text-sm leading-relaxed text-paper/80">
                {edition.fallback_reason === "no_relevant_stories"
                  ? "No encontramos suficientes noticias para tus intereses. Esta selección general respeta los temas que excluiste."
                  : "Aún no tenemos preferencias temáticas. Te proponemos una selección general de noticias verificadas."}
              </p>
            )}
            {edition.kind === "personalized" && (
              <p className="mt-4 text-sm leading-relaxed text-paper/80">
                Una selección basada en tus preferencias guardadas, con enlaces
                para profundizar en cada historia.
              </p>
            )}
            {edition.stories.length ? (
              <>
                <button
                  disabled={generating}
                  className="mt-6 min-h-11 border border-paper/60 px-5 py-3 text-sm font-medium transition hover:bg-paper/10 disabled:cursor-wait disabled:opacity-60"
                  onClick={() => void generate()}
                >
                  {generating
                    ? "Preparando y validando tu audio…"
                    : audio
                      ? "Generar audio de nuevo"
                      : "Generar mi audio"}
                </button>
                <p className="mt-3 text-xs leading-relaxed text-paper/70">
                  Se genera al pedirlo en esta página; puede tardar unos minutos.
                </p>
              </>
            ) : (
              <p role="status" className="mt-5 text-sm text-paper/80">
                Aún no hay noticias verificadas disponibles. Vuelve más tarde.
              </p>
            )}
            {audio && (
              <div className="mt-6 border-t border-paper/20 pt-5">
                <audio
                  controls
                  preload="metadata"
                  className="w-full"
                  src={audio.url}
                  aria-label="Reproducir mi boletín personalizado"
                  onError={() =>
                    setError(
                      "No se pudo reproducir el audio. Intenta generarlo de nuevo.",
                    )
                  }
                >
                  Tu navegador no admite audio.
                </audio>
                <p className="mt-3 text-xs text-paper/80">
                  Duración validada:{" "}
                  {Math.floor(Math.round(audio.edition.measured_seconds) / 60)}:
                  {String(
                    Math.round(audio.edition.measured_seconds) % 60,
                  ).padStart(2, "0")}{" "}
                  · margen máximo de 5 %.
                </p>
              </div>
            )}
          </div>
          <h3 className="label-caps mt-8 border-b border-ink/15 pb-3 text-xs">
            {audio
              ? "Historias incluidas en el audio"
              : "Historias de esta selección"}
          </h3>
          <ol className="divide-y divide-ink/15">
            {edition.stories.map((story, index) => {
              const url = safeSourceUrl(story.url);
              const { story_id: storyId } = story;
              const storyFeedback =
                typeof storyId === "number" ? feedback[storyId] : undefined;
              return (
                <li key={`${story.title}-${index}`} className="flex gap-4 py-5">
                  <span
                    aria-hidden="true"
                    className="pt-1 font-serif text-sm text-rust"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <h4 className="font-serif text-xl leading-snug [overflow-wrap:anywhere]">
                      {story.title}
                    </h4>
                    {url ? (
                      <a
                        className="account-link mt-2 inline-block text-xs"
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Leer en {story.outlet}
                        <span className="sr-only">
                          : {story.title} (se abre en una pestaña nueva)
                        </span>
                      </a>
                    ) : (
                      <p className="mt-2 text-xs text-ink/65">
                        {story.outlet} · Enlace no disponible
                      </p>
                    )}
                    {typeof storyId === "number" && storyId > 0 && (
                      <div className="mt-3">
                        <div className="flex flex-wrap gap-2">
                          {feedbackOptions.map(({ action, label }) => {
                            const pressed = storyFeedback?.action === action;
                            return (
                              <button
                                key={action}
                                type="button"
                                aria-pressed={pressed}
                                disabled={storyFeedback?.pending}
                                onClick={() => void sendFeedback(storyId, action)}
                                className="min-h-11 border border-ink/25 px-3 text-xs font-medium transition hover:border-teal disabled:cursor-wait disabled:opacity-60 aria-pressed:border-teal aria-pressed:bg-teal aria-pressed:text-paper"
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        {storyFeedback?.error ? (
                          <p role="alert" className="mt-2 text-xs text-rust-dim">
                            {storyFeedback.error}
                          </p>
                        ) : (
                          storyFeedback?.action &&
                          !storyFeedback.pending && (
                            <p role="status" className="mt-2 text-xs text-teal">
                              Opinión guardada.
                            </p>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {audio?.edition.script && (
            <details className="mt-5 border-t border-ink/15 pt-4">
              <summary className="account-link cursor-pointer text-sm">
                Leer transcripción del audio
              </summary>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink/75">
                {audio.edition.script}
              </p>
            </details>
          )}
        </>
      )}
    </section>
  );
}
