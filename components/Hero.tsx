import Link from "next/link";

const bars = [40, 70, 30, 90, 55, 20, 65, 45, 80, 35, 60, 25, 75, 50, 30];

export default function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl gap-14 px-6 py-16 sm:px-10 sm:py-24 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:py-32">
      <div>
        <p className="label-caps text-xs text-rust">Boletín diario narrado</p>
        <h1 className="mt-5 font-serif text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
          Las noticias de Chile,
          <br />
          contadas en voz alta.
        </h1>
        <p className="mt-6 max-w-md text-lg text-ink/70">
          Cada mañana revisamos decenas de medios chilenos, agrupamos lo que
          realmente importa y te lo enviamos como un audio de pocos minutos.
          Nada de scrollear titulares — solo escuchar.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-6">
          <Link
            href="#suscribirse"
            className="bg-rust px-7 py-3.5 text-sm font-medium text-paper transition hover:bg-rust-dim"
          >
            Recibir en WhatsApp
          </Link>
          <Link
            href="/ejemplo"
            className="label-caps text-xs text-ink underline decoration-rust decoration-2 underline-offset-4 transition hover:text-rust"
          >
            Ver un ejemplo →
          </Link>
        </div>
      </div>

      <div className="w-full bg-teal p-7 text-paper lg:max-w-sm lg:justify-self-end lg:p-8">
        <p className="label-caps text-xs text-paper/75">Audio de muestra</p>
        <h2 className="mt-2 font-serif text-2xl">Una edición de ejemplo</h2>
        <p className="mt-3 text-sm leading-relaxed text-paper/75">
          Escucha una edición de archivo y elige entre tres duraciones.
        </p>

        <div aria-hidden="true" className="mt-6 flex h-16 items-end gap-[3px]">
          {bars.map((h, i) => (
            <span
              key={i}
              className="w-1.5 bg-paper/70"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>

        <div className="mt-6 border-t border-paper/20 pt-5">
          <Link
            href="/ejemplo"
            className="inline-flex min-h-11 items-center gap-3 border border-paper/50 px-4 py-2 text-sm font-medium transition hover:border-paper hover:bg-paper/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
          >
            <span
              aria-hidden="true"
              className="h-0 w-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-paper"
            />
            Escuchar audios de muestra
          </Link>
        </div>
      </div>
    </section>
  );
}
