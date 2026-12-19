# web

Sitio de Daily News: landing page y ejemplo de edición diaria.

Stack: Next.js (App Router) + TypeScript + Tailwind CSS v4.

## Desarrollo

```bash
cp .env.example .env.local   # y completa las variables
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

- `/` — landing page del producto
- `/ejemplo` — ejemplo de una edición diaria con audio narrado
- `/registro` y `/ingresar` — cuenta web
- `/cuenta` — cuestionario editable, selección personalizada y audio validado

## Variables de entorno

Ver [.env.example](.env.example). Ninguna es requerida para desarrollo local
(hay valores por defecto), pero `NEXT_PUBLIC_WHATSAPP_URL` y
`NEXT_PUBLIC_SITE_URL` deben apuntar a los valores reales en producción.

Para las cuentas, configura `DAILY_NEWS_BACKEND_URL` con el origen del servicio
WSGI de `Daily-News-CL/backend` (por ejemplo `http://127.0.0.1:8000`, sin
`/api/v1`). Es una variable **solo de servidor**. El servicio debe tener las
migraciones de cuentas aplicadas y la generación de audio configurada.

El navegador llama a `/api/v1/...` en el mismo origen. El Route Handler convierte
el bearer del backend en una cookie HttpOnly, SameSite=Strict, Secure en producción
y de hasta 24 horas; no se guarda en localStorage ni se devuelve a JavaScript.
Las escrituras requieren un Origin del mismo sitio. Cerrar sesión elimina la
cookie local; el backend no ofrece revocación y el token expira a las 24 horas.
No se vinculan canales ni se activan suscripciones desde el cuestionario.

## Verificación

```bash
npm test
npm run lint
npx next typegen
npx tsc --noEmit
npm run build
```

Las pruebas de contrato del proxy usan respuestas de backend controladas; no
llaman a servicios pagos. La prueba de audio valida las duraciones medidas por
el backend con un margen máximo del 5 % antes de habilitar su reproducción.

## Deploy

Recomendado: [Vercel](https://vercel.com) — conecta el repo, sin
configuración adicional (detecta Next.js automáticamente). Define las
variables de entorno del `.env.example` en el dashboard del proyecto.

Alternativa en AWS: [Amplify Hosting](https://aws.amazon.com/amplify/hosting/)
soporta Next.js con SSR de forma similar a Vercel. Para más control (ECS,
CloudFront, etc.) se puede usar `output: "standalone"` en `next.config.ts` y
un Dockerfile — no incluido aún, agregar si se decide ese camino.
