"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { accountRequest, AccountError } from "@/lib/account-api";

export default function AuthForm({ mode }: { mode: "register" | "login" }) {
  const register = mode === "register";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await accountRequest(`auth/${mode}`, "POST", {
        email: String(form.get("email")).trim(),
        password: form.get("password"),
      });
      router.replace("/cuenta");
    } catch (error) {
      setError(
        error instanceof AccountError && error.status === 401
          ? "El correo o la contraseña no son correctos."
          : error instanceof Error
            ? error.message
            : "No pudimos iniciar sesión.",
      );
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-12 lg:grid-cols-2 lg:gap-24">
      <section>
        <p className="label-caps text-xs text-rust">Tu tiempo, tus noticias</p>
        <h1 className="mt-4 max-w-lg font-serif text-4xl font-semibold leading-tight sm:text-5xl">
          {register
            ? "Un boletín a tu medida."
            : "Qué bueno tenerte de vuelta."}
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-ink/70">
          Elige lo que te interesa y escucha las noticias verificadas en 5, 10 o
          15 minutos. Tú decides por dónde empezar.
        </p>
        <p className="mt-8 max-w-md border-l-2 border-rust pl-5 text-sm leading-relaxed text-ink/70">
          Crear una cuenta no activa envíos por WhatsApp ni Telegram. Tus
          preferencias se pueden cambiar cuando quieras.
        </p>
      </section>
      <section
        className="border border-ink/15 bg-white/35 p-6 sm:p-9"
        aria-labelledby="auth-heading"
      >
        <h2 id="auth-heading" className="font-serif text-2xl">
          {register ? "Crea tu cuenta" : "Inicia sesión"}
        </h2>
        <form
          method="post"
          action={`/api/v1/auth/${mode}`}
          onSubmit={submit}
          className="mt-7 space-y-5"
        >
          <noscript>
            <p className="account-error">
              Activa JavaScript para usar tu cuenta de Daily News.
            </p>
          </noscript>
          <fieldset disabled={busy} className="space-y-5 disabled:opacity-60">
            <div>
              <label htmlFor="email" className="account-label">
                Correo electrónico
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                className="account-input"
              />
            </div>
            <div>
              <label htmlFor="password" className="account-label">
                Contraseña
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 12 : 1}
                maxLength={128}
                required
                aria-describedby={register ? "password-help" : undefined}
                className="account-input"
              />
              {register && (
                <p id="password-help" className="mt-2 text-xs text-ink/65">
                  Entre 12 y 128 caracteres.
                </p>
              )}
            </div>
            <button className="account-primary w-full" type="submit">
              {busy
                ? "Un momento…"
                : register
                  ? "Crear mi cuenta"
                  : "Entrar a mi cuenta"}
            </button>
          </fieldset>
          {error && (
            <p role="alert" className="account-error">
              {error}
            </p>
          )}
        </form>
        <p className="mt-6 text-sm text-ink/70">
          {register ? "¿Ya tienes una cuenta?" : "¿Primera vez por aquí?"}{" "}
          <Link
            className="account-link"
            href={register ? "/ingresar" : "/registro"}
          >
            {register ? "Iniciar sesión" : "Crear una cuenta"}
          </Link>
        </p>
        {register && (
          <p className="mt-6 text-xs leading-relaxed text-ink/60">
            Conoce cómo tratamos tus datos en nuestra{" "}
            <Link className="account-link" href="/privacidad">
              política de privacidad
            </Link>{" "}
            y revisa los{" "}
            <Link className="account-link" href="/terminos">
              términos de uso
            </Link>
            .
          </p>
        )}
      </section>
    </div>
  );
}
