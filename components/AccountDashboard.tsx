"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AccountError,
  AccountMe,
  accountRequest,
  bulletinPreferencesKey,
  deliveryTimeOrDefault,
  Preferences,
  safeTelegramUrl,
  TelegramDeepLink,
  TelegramLinkStatus,
} from "@/lib/account-api";
import { isSignedIn, subscribeToSession } from "@/lib/account-session";
import PreferencesForm from "@/components/PreferencesForm";
import PersonalBulletin from "@/components/PersonalBulletin";
import NarrationVoicePicker from "@/components/NarrationVoicePicker";

export default function AccountDashboard() {
  const router = useRouter();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [telegram, setTelegram] = useState<TelegramLinkStatus | null>(null);
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null);
  const [telegramError, setTelegramError] = useState("");
  const [telegramPending, setTelegramPending] = useState<
    "linking" | "refreshing" | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const onExpired = useCallback(() => {
    setPreferences(null);
    setTelegram(null);
    setDeepLinkUrl(null);
    setExpired(true);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let hadSession = isSignedIn();
    const unsubscribe = subscribeToSession(() => {
      const signedIn = isSignedIn();
      if (hadSession && !signedIn) {
        controller.abort();
        onExpired();
        setLoading(false);
      }
      hadSession = signedIn;
    });
    accountRequest<AccountMe>("me", "GET", undefined, controller.signal)
      .then((data) => {
        setPreferences(data.preferences);
        setTelegram(data.telegram);
        setEditing(data.preferences.status === "pending");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof AccountError && error.status === 401) onExpired();
        else setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      unsubscribe();
      controller.abort();
    };
  }, [onExpired, retry]);
  async function connectTelegram() {
    setTelegramPending("linking");
    setTelegramError("");
    setDeepLinkUrl(null);
    try {
      const result = await accountRequest<TelegramDeepLink>(
        "me/telegram-link",
        "POST",
      );
      const url = safeTelegramUrl(result.deep_link_url);
      if (!url) {
        setTelegramError("No recibimos un enlace válido para abrir Telegram.");
        return;
      }
      setDeepLinkUrl(url);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) onExpired();
      else
        setTelegramError(
          error instanceof Error
            ? error.message
            : "No pudimos conectar con Telegram.",
        );
    } finally {
      setTelegramPending(null);
    }
  }
  async function refreshTelegram() {
    setTelegramPending("refreshing");
    setTelegramError("");
    try {
      const { telegram } = await accountRequest<AccountMe>("me");
      setTelegram(telegram);
      if (telegram.connected) setDeepLinkUrl(null);
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) onExpired();
      else
        setTelegramError(
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el estado de Telegram.",
        );
    } finally {
      setTelegramPending(null);
    }
  }
  async function logout() {
    setLoggingOut(true);
    setError("");
    try {
      await accountRequest("auth/logout", "POST");
      setPreferences(null);
      router.replace("/ingresar");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "No pudimos cerrar sesión.",
      );
      setLoggingOut(false);
    }
  }
  if (loading)
    return (
      <p role="status" className="py-16 text-ink/70">
        Abriendo tu cuenta…
      </p>
    );
  if (expired)
    return (
      <section className="max-w-lg py-10">
        <p className="label-caps text-xs text-rust">Tu cuenta</p>
        <h1 className="mt-4 font-serif text-4xl">
          Inicia sesión para continuar.
        </h1>
        <p className="mt-5 text-ink/70">
          Tu sesión no está activa. Entra a tu cuenta para ver y editar tus
          preferencias.
        </p>
        <Link href="/ingresar" className="account-primary mt-7 inline-block">
          Iniciar sesión
        </Link>
        <p className="mt-5 text-sm">
          ¿Aún no tienes cuenta?{" "}
          <Link className="account-link" href="/registro">
            Crear cuenta
          </Link>
        </p>
      </section>
    );
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-ink/20 pb-9">
        <div>
          <p className="label-caps text-xs text-rust">Mi Daily News</p>
          <h1 className="mt-3 font-serif text-4xl font-semibold sm:text-5xl">
            Tu día, bien informado.
          </h1>
          <p className="mt-4 max-w-xl text-ink/70">
            Menos ruido. Más de lo que te importa, en el tiempo que tienes.
          </p>
        </div>
        {preferences && (
          <button
            disabled={loggingOut}
            onClick={() => void logout()}
            className="account-link min-h-11 text-sm"
          >
            {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        )}
      </div>
      {error && (
        <div className="mt-6">
          <p role="alert" className="account-error">
            {error}
          </p>
          {!preferences && (
            <button
              className="account-link mt-4"
              onClick={() => {
                setLoading(true);
                setError("");
                setRetry(retry + 1);
              }}
            >
              Volver a intentar
            </button>
          )}
        </div>
      )}
      {message && (
        <p
          role="status"
          className="mt-6 border-l-2 border-teal bg-teal/5 p-4 text-sm text-teal"
        >
          {message}
        </p>
      )}
      {preferences && (
        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="min-w-0 space-y-8">
            <section aria-labelledby="preferences-heading">
              <p className="label-caps text-xs text-rust">A tu medida</p>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
                <h2
                  id="preferences-heading"
                  className="font-serif text-3xl font-semibold"
                >
                  Tus preferencias
                </h2>
                {!editing && (
                  <button
                    className="account-link text-sm"
                    onClick={() => {
                      setEditing(true);
                      setMessage("");
                    }}
                  >
                    Editar preferencias
                  </button>
                )}
              </div>
              {editing ? (
                <PreferencesForm
                  preferences={preferences}
                  onExpired={onExpired}
                  onCancel={() => setEditing(false)}
                  onSave={(data) => {
                    setPreferences(
                      (current) => current && {
                        ...data,
                        narration_voice: current.narration_voice,
                      },
                    );
                    setEditing(false);
                    setMessage(
                      data.status === "skipped"
                        ? "Usaremos una edición general. Puedes personalizarla cuando quieras."
                        : "Preferencias guardadas. Tu próxima selección ya las tiene en cuenta.",
                    );
                  }}
                />
              ) : (
                <>
                  <dl className="mt-6 space-y-5 text-sm">
                    <div>
                      <dt className="text-ink/60">Me interesa</dt>
                      <dd className="mt-1 leading-relaxed [overflow-wrap:anywhere]">
                        {preferences.preferred_topics.join(", ") ||
                          "Sin preferencia"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/60">Prefiero dejar fuera</dt>
                      <dd className="mt-1 leading-relaxed [overflow-wrap:anywhere]">
                        {preferences.excluded_topics.join(", ") || "Ningún tema"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/60">Alcance geográfico</dt>
                      <dd className="mt-1 [overflow-wrap:anywhere]">
                        {preferences.geographic_scope || "Sin preferencia"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/60">Tiempo para escuchar</dt>
                      <dd className="mt-1">
                        {preferences.preferred_duration_minutes ?? 5} minutos
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/60">Hora de envío</dt>
                      <dd className="mt-1">
                        {deliveryTimeOrDefault(preferences.delivery_time)} (Chile)
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-7 border-t border-ink/15 pt-5 text-xs leading-relaxed text-ink/65">
                    Tus preferencias son privadas. Si quieres, puedes conectar
                    Telegram por separado.
                  </p>
                </>
              )}
            </section>
            <NarrationVoicePicker
              activeVoice={preferences.narration_voice}
              onExpired={onExpired}
              onSaved={(narration_voice) =>
                setPreferences(
                  (current) => current && { ...current, narration_voice },
                )
              }
            />
            {telegram && (
              <section
                aria-labelledby="telegram-heading"
                className="border-t border-ink/15 pt-6"
              >
                <h2
                  id="telegram-heading"
                  className="font-serif text-2xl font-semibold"
                >
                  Telegram
                </h2>
                <p role="status" className="mt-3 text-sm font-medium">
                  {telegram.connected ? "Conectado" : "Sin conectar"}
                </p>
                {!telegram.connected && (
                  <p className="mt-2 text-sm leading-relaxed text-ink/70">
                    Abre el bot y pulsa «Iniciar» en Telegram. Luego vuelve aquí
                    y actualiza el estado.
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  {!telegram.connected && (
                    <button
                      type="button"
                      className="account-primary"
                      disabled={telegramPending !== null || loggingOut}
                      onClick={() => void connectTelegram()}
                    >
                      {telegramPending === "linking"
                        ? "Preparando enlace…"
                        : "Conectar Telegram"}
                    </button>
                  )}
                  {deepLinkUrl && (
                    <a
                      href={deepLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="account-link inline-flex min-h-11 items-center text-sm"
                    >
                      Abrir en Telegram
                    </a>
                  )}
                  <button
                    type="button"
                    className="account-link min-h-11 text-sm disabled:opacity-60"
                    disabled={telegramPending !== null || loggingOut}
                    onClick={() => void refreshTelegram()}
                  >
                    {telegramPending === "refreshing"
                      ? "Actualizando…"
                      : "Actualizar estado"}
                  </button>
                </div>
                {telegramError && (
                  <p role="alert" className="account-error mt-4">
                    {telegramError}
                  </p>
                )}
              </section>
            )}
          </div>
          <PersonalBulletin
            key={bulletinPreferencesKey(preferences)}
            onExpired={onExpired}
          />
        </div>
      )}
    </>
  );
}
