import type { AudioFormat } from "@/components/AudioPlayerCard";
import type { Story } from "@/components/StoryList";

export const edition = {
  date: "Martes 26 de agosto, 2025",
};

export const formats = [
  {
    id: "5min",
    minutes: 5,
    label: "5 min",
    title: "Resumen breve",
    description: "Los titulares y lo esencial de cada historia.",
    src: "/audio/ejemplo-5min.mp3",
    duration: "5:00",
    durationSeconds: 300.048,
  },
  {
    id: "10min",
    minutes: 10,
    label: "10 min",
    title: "Edición estándar",
    description: "Los mismos titulares, con contexto y datos clave.",
    src: "/audio/ejemplo-10min.mp3",
    duration: "10:00",
    durationSeconds: 600.048,
  },
  {
    id: "15min",
    minutes: 15,
    label: "15 min",
    title: "Edición completa",
    description: "Las cinco historias con más antecedentes, análisis y reacciones.",
    src: "/audio/ejemplo-15min.mp3",
    duration: "15:00",
    durationSeconds: 900.048,
  },
] satisfies readonly [AudioFormat, ...AudioFormat[]];

export const stories: Story[] = [
  {
    category: "Economía",
    headline: "Banco Central reduce la tasa de política monetaria al 4,75%",
    teaser:
      "En su última reunión antes de esta edición, el Consejo acordó por unanimidad recortar la tasa en 25 puntos base.",
    source: "Banco Central de Chile",
    url: "https://www.bcentral.cl/contenido/-/details/comunicado-rpm-julio-2025",
  },
  {
    category: "Política",
    headline: "Comienza el nuevo aporte previsional del empleador",
    teaser:
      "El Gobierno dio inicio a la implementación del 1% adicional, a cargo de los empleadores desde las remuneraciones de agosto.",
    source: "Subsecretaría de Previsión Social",
    url: "https://previsionsocial.gob.cl/gobierno-da-inicio-al-nuevo-1-de-cotizacion-del-empleador-en-empresa-de-la-granja-en-el-marco-de-la-reforma-de-pensiones/",
  },
  {
    category: "Santiago",
    headline: "Metro de Santiago cierra un pasillo de combinación en Baquedano por obras de Línea 7",
    teaser:
      "La combinación entre las líneas 1 y 5 sigue disponible con un nuevo recorrido a pie dentro de la estación.",
    source: "T13",
    url: "https://www.t13.cl/noticia/nacional/desde-hoy-metro-santiago-cierra-pasillo-combinacion-baquedano-por-obras-linea-7-26-8-2025",
  },
  {
    category: "Deportes",
    headline: "La nómina de La Roja para los duelos de Eliminatorias ante Brasil y Uruguay",
    teaser:
      "La Federación anunció 28 convocados para las últimas dos fechas. Nicolás Córdova dirigirá a Chile en ambos partidos.",
    source: "La Roja",
    url: "https://laroja.cl/new/la-nmina-de-la-roja-para-los-duelos-de-eliminatorias-ante-brasil-y-uruguay",
  },
  {
    category: "Clima",
    headline: "Autoridades informaron sobre un evento meteorológico para la zona centro del país",
    teaser:
      "En un aviso de archivo del 20 de agosto, Senapred informó del paso de aire polar entre las regiones de Valparaíso y Maule.",
    source: "Senapred",
    url: "https://www.senapred.cl/2025/08/20/autoridades-entregaron-informacion-por-evento-meteorologico-para-la-zona-centro-del-pais/",
  },
];
