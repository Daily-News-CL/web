"use client";

import { useState } from "react";
import {
  accountRequest,
  DEFAULT_DELIVERY_TIME,
  deliveryTimeOrDefault,
  Preferences,
  questionnairePreferences,
} from "@/lib/account-api";

export default function PreferencesForm({
  preferences,
  onSave,
  onCancel,
  onExpired,
}: {
  preferences: Preferences;
  onSave: (preferences: Preferences) => void;
  onCancel: () => void;
  onExpired: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(data: unknown) {
    setBusy(true);
    setError("");
    try {
      onSave(await accountRequest<Preferences>("me/preferences", "PUT", data));
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 401
      )
        onExpired();
      else
        setError(
          error instanceof Error
            ? error.message
            : "No pudimos guardar tus preferencias.",
        );
    } finally {
      setBusy(false);
    }
  }
  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      void save(questionnairePreferences(form));
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Revisa tus preferencias.",
      );
    }
  }
  return (
    <form
      onSubmit={submit}
      className="mt-6"
      aria-label="Cuestionario de preferencias"
    >
      <p className="text-sm leading-relaxed text-ink/70">
        Cuéntanos qué quieres escuchar. Todas las preguntas son opcionales y
        puedes cambiarlas después.
      </p>
      <fieldset disabled={busy} className="mt-6 space-y-6 disabled:opacity-60">
        <div>
          <label htmlFor="interests" className="account-label">
            ¿Qué temas te interesan?
          </label>
          <input
            className="account-input"
            id="interests"
            name="interests"
            defaultValue={preferences.preferred_topics.join(", ")}
            placeholder="Economía, cultura, ciencia"
            aria-describedby="topics-help"
          />
          <p
            id="topics-help"
            className="mt-2 text-xs leading-relaxed text-ink/65"
          >
            Separa los temas con comas. Hasta 20 temas de 100 caracteres por
            lista.
          </p>
        </div>
        <div>
          <label htmlFor="exclusions" className="account-label">
            ¿Qué prefieres dejar fuera?
          </label>
          <input
            className="account-input"
            id="exclusions"
            name="exclusions"
            defaultValue={preferences.excluded_topics.join(", ")}
            placeholder="Por ejemplo: deportes"
            aria-describedby="topics-help"
          />
        </div>
        <div>
          <label htmlFor="geography" className="account-label">
            ¿Qué lugar te interesa?
          </label>
          <input
            className="account-input"
            id="geography"
            name="geography"
            maxLength={100}
            defaultValue={preferences.geographic_scope ?? ""}
            placeholder="Valparaíso, Internacional…"
            aria-describedby="geography-help"
          />
          <p id="geography-help" className="mt-2 text-xs text-ink/65">
            Un lugar o alcance. Déjalo vacío si no tienes preferencia.
          </p>
        </div>
        <fieldset>
          <legend className="account-label">¿Cuánto tiempo tienes?</legend>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {([5, 10, 15] as const).map((duration) => (
              <label
                key={duration}
                className="flex cursor-pointer flex-wrap items-center justify-center gap-2 border border-ink/25 p-3 text-sm has-checked:border-rust has-checked:bg-rust/5"
              >
                <input
                  className="accent-rust"
                  type="radio"
                  name="duration"
                  value={duration}
                  defaultChecked={
                    duration === (preferences.preferred_duration_minutes ?? 5)
                  }
                />
                <span>{duration} min</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="delivery_time" className="account-label">
            ¿A qué hora quieres recibir tu resumen diario?
          </label>
          <input
            className="account-input"
            type="time"
            id="delivery_time"
            name="delivery_time"
            defaultValue={deliveryTimeOrDefault(preferences.delivery_time)}
            aria-describedby="delivery-time-help"
            required
          />
          <p id="delivery-time-help" className="mt-2 text-xs text-ink/65">
            Hora de Chile (America/Santiago). Por defecto: {DEFAULT_DELIVERY_TIME}.
          </p>
        </div>
        <p className="border-t border-ink/15 pt-5 text-xs leading-relaxed text-ink/70">
          Guardar o saltar este cuestionario no vincula canales ni activa
          envíos. Si no hay noticias relevantes, te mostraremos una edición
          general identificada.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="account-primary">
            {busy ? "Guardando…" : "Guardar preferencias"}
          </button>
          {preferences.status !== "pending" && (
            <button
              type="button"
              onClick={onCancel}
              className="account-link text-sm"
            >
              Cancelar
            </button>
          )}
        </div>
        <button
          type="button"
          className="account-link text-sm"
          onClick={() => void save({ status: "skipped" })}
        >
          {preferences.status === "pending"
            ? "Saltar por ahora y ver edición general"
            : "Borrar preferencias y usar edición general"}
        </button>
      </fieldset>
      {error && (
        <p role="alert" className="account-error mt-5">
          {error}
        </p>
      )}
    </form>
  );
}
