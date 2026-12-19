"use client";

import { useEffect, useRef, useState } from "react";
import {
  AccountError,
  fetchVoiceCatalog,
  saveNarrationVoice,
  type NarrationVoice,
  type VoiceCatalog,
} from "@/lib/account-api";

type Preview = {
  id: string;
  audio: HTMLAudioElement;
  events: AbortController;
};

function releasePreview({ audio, events }: Preview) {
  events.abort();
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

export default function NarrationVoicePicker({
  activeVoice,
  onSaved,
  onExpired,
}: {
  activeVoice: string;
  onSaved: (voice: string) => void;
  onExpired: () => void;
}) {
  const [catalog, setCatalog] = useState<VoiceCatalog | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [previewMessage, setPreviewMessage] = useState("");
  const preview = useRef<Preview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchVoiceCatalog(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCatalog(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof AccountError && error.status === 401) onExpired();
        else setCatalogError("No pudimos cargar las voces de narración.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [onExpired, retry]);

  useEffect(
    () => () => {
      const current = preview.current;
      preview.current = null;
      if (current) releasePreview(current);
    },
    [],
  );

  function reloadCatalog() {
    setLoading(true);
    setCatalogError("");
    setRetry((attempt) => attempt + 1);
  }

  function togglePreview(voice: NarrationVoice) {
    if (!voice.sample_url) return;
    const current = preview.current;
    if (current?.id === voice.id && !current.audio.paused) {
      current.audio.pause();
      setPlaying(null);
      return;
    }

    if (current && current.id !== voice.id) {
      preview.current = null;
      releasePreview(current);
    }
    const next =
      current?.id === voice.id
        ? current
        : {
            id: voice.id,
            audio: new Audio(voice.sample_url),
            events: new AbortController(),
          };
    const { audio, events } = next;
    preview.current = next;
    setPreviewMessage("");
    setPlaying(voice.id);
    function handlePreviewError() {
      if (preview.current !== next) return;
      preview.current = null;
      releasePreview(next);
      setPlaying(null);
      setPreviewMessage(
        "No pudimos reproducir la muestra. Estamos actualizando el enlace; vuelve a intentarlo en unos segundos.",
      );
      reloadCatalog();
    }
    if (next !== current) {
      audio.addEventListener(
        "ended",
        () => {
          if (preview.current === next) setPlaying(null);
        },
        { signal: events.signal },
      );
      audio.addEventListener("error", handlePreviewError, {
        signal: events.signal,
      });
    }
    void audio.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        handlePreviewError();
      }
    });
  }

  async function save() {
    if (!selected || selected === activeVoice) return;
    setSaving(true);
    setSaveError("");
    setSaved(false);
    try {
      const data = await saveNarrationVoice(selected);
      onSaved(data.narration_voice);
      setSelected(null);
      setSaved(true);
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) onExpired();
      else setSaveError("No pudimos guardar tu voz. Vuelve a intentarlo.");
    } finally {
      setSaving(false);
    }
  }

  const active = catalog?.voices.find((voice) => voice.id === activeVoice);
  return (
    <section
      aria-labelledby="voice-heading"
      className="border-t border-ink/20 pt-7"
    >
      <p className="label-caps text-xs text-rust">Tu boletín, a tu manera</p>
      <h2 id="voice-heading" className="mt-3 font-serif text-3xl font-semibold">
        Voz de narración
      </h2>
      <div className="mt-4 border-l-2 border-teal bg-teal/5 px-4 py-3 text-sm">
        <p>
          Voz activa: <strong>{active?.display_name ?? activeVoice}</strong>
        </p>
        {active && (
          <p className="mt-1 text-ink/70">
            {active.accent} · {active.description}
          </p>
        )}
      </div>
      {loading && (
        <p role="status" className="mt-4 text-sm text-ink/70">
          {catalog ? "Actualizando muestras…" : "Cargando voces…"}
        </p>
      )}
      {catalogError && (
        <div className="mt-4">
          <p role="alert" className="account-error">
            {catalogError}
          </p>
          <button
            type="button"
            className="account-link mt-2 min-h-11 text-sm"
            onClick={reloadCatalog}
          >
            Volver a intentar
          </button>
        </div>
      )}
      {catalog && (
        <>
          <fieldset disabled={saving} className="mt-5">
            <legend className="account-label">Elige una voz de Deepgram</legend>
            <p className="mt-2 text-sm text-ink/70">
              Escucha una muestra de 15 a 20 segundos antes de elegir.
            </p>
            <ul className="mt-3 max-h-80 divide-y divide-ink/15 overflow-y-auto border border-ink/20">
              {catalog.voices.map((voice) => (
                <li
                  key={voice.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-1"
                >
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
                    <input
                      type="radio"
                      name="narration-voice"
                      value={voice.id}
                      className="accent-rust"
                      checked={(selected ?? activeVoice) === voice.id}
                      onChange={() => {
                        setSelected(voice.id);
                        setSaved(false);
                      }}
                    />
                    <span>
                      <span className="block font-semibold">
                        {voice.display_name}
                      </span>
                      <span className="block text-xs text-ink/70">
                        {voice.accent}
                      </span>
                    </span>
                  </label>
                  <button
                    type="button"
                    className="account-link min-h-11 text-sm disabled:no-underline"
                    aria-label={
                      !voice.sample_url
                        ? `Muestra no disponible para ${voice.display_name}`
                        : `${playing === voice.id ? "Pausar" : "Escuchar"} muestra de ${voice.display_name}`
                    }
                    disabled={!voice.sample_url || loading}
                    onClick={() => togglePreview(voice)}
                  >
                    {!voice.sample_url
                      ? "Sin muestra"
                      : playing === voice.id ? "Pausar" : "Escuchar"}
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>
          {previewMessage && (
            <p role="status" className="mt-3 text-sm text-ink/70">
              {previewMessage}
            </p>
          )}
          <button
            type="button"
            className="account-primary mt-5"
            disabled={saving || !selected || selected === activeVoice}
            onClick={() => void save()}
          >
            {saving ? "Guardando…" : "Guardar voz"}
          </button>
          {saved && (
            <p role="status" className="mt-3 text-sm text-teal">
              Voz guardada.
            </p>
          )}
          {saveError && (
            <p role="alert" className="account-error mt-3">
              {saveError}
            </p>
          )}
        </>
      )}
    </section>
  );
}
