"use client";

import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

const bars = [30, 55, 80, 45, 65, 25, 70, 90, 40, 60, 35, 75, 50, 85, 30, 55];

export type AudioFormat = {
  id: "5min" | "10min" | "15min";
  minutes: 5 | 10 | 15;
  label: "5 min" | "10 min" | "15 min";
  title: string;
  description: string;
  src: string;
  duration: string;
  durationSeconds: number;
};

type AudioPlayerCardProps = {
  date: string;
  storyCount: number;
  formats: readonly [AudioFormat, ...AudioFormat[]];
};

function formatTime(seconds: number) {
  const wholeSeconds = Math.floor(seconds);
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function readDuration(audio: HTMLAudioElement) {
  return Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
}

export default function AudioPlayerCard({
  date,
  storyCount,
  formats,
}: AudioPlayerCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const playbackRequest = useRef(0);
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [measuredDuration, setMeasuredDuration] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const format = formats[selected];
  const durationSeconds = measuredDuration ?? format.durationSeconds;
  const durationLabel = measuredDuration === null
    ? format.duration
    : formatTime(Math.round(measuredDuration));
  const attachAudio = useCallback((audio: HTMLAudioElement | null) => {
    audioRef.current = audio;
    if (audio?.readyState) setMeasuredDuration(readDuration(audio));
    if (audio?.error) setFailed(true);
  }, []);

  function showError(audio: HTMLAudioElement) {
    audio.pause();
    setPlaying(false);
    setFailed(true);
  }

  function play(audio: HTMLAudioElement) {
    const request = ++playbackRequest.current;
    void audio.play().catch((error: unknown) => {
      if (request !== playbackRequest.current) return;
      if (error instanceof DOMException &&
          (error.name === "AbortError" || error.name === "NotAllowedError")) return;
      showError(audio);
    });
  }

  function restart(src: string) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setPlaying(false);
    setElapsed(0);
    setMeasuredDuration(null);
    setFailed(false);
    audio.src = src;
    audio.load();
    play(audio);
  }

  function selectFormat(index: number) {
    if (index === selected) return;
    setSelected(index);
    restart(formats[index].src);
  }

  function handleFormatKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        next = (index - 1 + formats.length) % formats.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % formats.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = formats.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    radioRefs.current[next]?.focus();
    selectFormat(next);
  }

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      play(audio);
    } else {
      playbackRequest.current++;
      audio.pause();
    }
  }

  return (
    <div className="bg-teal p-7 text-paper sm:p-8">
      <p className="label-caps text-xs text-paper/60">
        Ejemplo · audio de muestra
      </p>
      <p className="mt-2 font-serif text-2xl">{date}</p>

      <p id="example-audio-formats" className="label-caps mt-6 text-xs text-paper/75">
        Duración de la edición
      </p>
      <div role="radiogroup" aria-labelledby="example-audio-formats" className="mt-2 grid grid-cols-3 gap-2">
        {formats.map((option, index) => (
          <button
            key={option.id}
            ref={(button) => { radioRefs.current[index] = button; }}
            type="button"
            role="radio"
            aria-checked={selected === index}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => selectFormat(index)}
            onKeyDown={(event) => handleFormatKey(event, index)}
            className={`min-h-11 border px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper ${
              selected === index ? "border-paper bg-paper font-semibold text-teal" : "border-paper/50 hover:border-paper"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="mt-4 font-serif text-lg">{format.title}</p>
      <p className="mt-1 text-sm text-paper/75">{format.description}</p>

      <div aria-hidden="true" className="mt-6 flex h-20 items-end gap-[3px]">
        {bars.map((h, i) => (
          <span
            key={i}
            className={`w-1.5 transition-colors ${
              playing ? "bg-paper" : "bg-paper/50"
            }`}
            style={{ height: `${h}%` }}
          />
        ))}
      </div>

      <div className="mt-6 flex items-center gap-4 border-t border-paper/20 pt-5">
        <button
          type="button"
          onClick={toggle}
          disabled={failed}
          aria-label={playing ? "Pausar" : "Reproducir"}
          className="flex h-11 w-11 shrink-0 items-center justify-center border border-paper/50 transition hover:border-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:opacity-50"
        >
          {playing ? (
            <span className="flex gap-1" aria-hidden>
              <span className="h-4 w-1.5 bg-paper" />
              <span className="h-4 w-1.5 bg-paper" />
            </span>
          ) : (
            <span
              className="ml-0.5 h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-paper"
              aria-hidden
            />
          )}
        </button>
        <div className="text-sm">
          <p className="text-paper">
            {storyCount} historias · {durationLabel}
          </p>
          <p className="text-paper/60">Narrado por Daily News</p>
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={durationSeconds}
        step="any"
        value={Math.min(elapsed, durationSeconds)}
        disabled={failed || measuredDuration === null}
        aria-label="Posición de reproducción"
        aria-valuetext={`${formatTime(elapsed)} de ${durationLabel}`}
        onChange={(event) => {
          const audio = audioRef.current;
          if (!audio) return;
          audio.currentTime = Number(event.currentTarget.value);
          setElapsed(audio.currentTime);
        }}
        className="mt-4 block w-full accent-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
      />
      <div aria-hidden="true" className="mt-1 flex justify-between text-xs tabular-nums text-paper/75">
        <span>{formatTime(elapsed)}</span>
        <span>{durationLabel}</span>
      </div>

      {failed && (
        <div className="mt-4 border-t border-paper/20 pt-4 text-sm">
          <p role="alert">No se pudo cargar el audio. Vuelve a intentarlo.</p>
          <button type="button" onClick={() => restart(format.src)} className="mt-2 min-h-11 px-2 underline">
            Reintentar
          </button>
        </div>
      )}

      <audio
        ref={attachAudio}
        src={formats[0].src}
        preload="metadata"
        onLoadedMetadata={(event) => setMeasuredDuration(readDuration(event.currentTarget))}
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)}
        onPlaying={(event) => setPlaying(!event.currentTarget.paused)}
        onPause={(event) => setPlaying(!event.currentTarget.paused)}
        onEnded={() => setPlaying(false)}
        onError={(event) => {
          if (event.currentTarget.error) showError(event.currentTarget);
        }}
        className="hidden"
      />
    </div>
  );
}
