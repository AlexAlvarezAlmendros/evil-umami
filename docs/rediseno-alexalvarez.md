# Rediseño alexalvarez.dev

Este fork viste Umami con la estética de [alexalvarez.dev](https://www.alexalvarez.dev) y
cambia el motor de gráficos de Chart.js a **Recharts + [Evil Charts](https://evilcharts.com)**.

Todo está pensado para que `git merge upstream/main` siga siendo trivial: el grueso del
rediseño vive en archivos nuevos y lo que se toca de upstream son media docena de líneas.

---

## Estética

### La capa de tokens

Umami no pinta con CSS suelto: usa `@umami/react-zen`, un design system construido sobre
Tailwind v4 que expone una capa de **custom properties** (`--surface-*`, `--text-*`,
`--border-*`, `--primary`, `--radius-*`, `--font-family`). Sus utilidades compiladas las
leen con `var()`, así que reescribir esas variables reviste la aplicación entera.

Eso es todo lo que hace [`src/app/theme-alexalvarez.css`](../src/app/theme-alexalvarez.css):

| | Portfolio | Token de react-zen |
| --- | --- | --- |
| Fondo de página | `#070706` | `--surface-raised` (es con lo que `body` pinta) |
| Tarjetas y paneles | `#0c0c0a` | `--surface-base` |
| Bordes hairline | `#1d1d1a` / `#2a2a26` | `--border-default` / `--border-strong` |
| Texto | `#f2f0ea` / `#a8a69d` / `#55554f` | `--text-primary` / `--text-muted` / `--text-disabled` |
| Acento acid | `#ccff00` | `--primary` |
| Esquinas | 0 | `--radius-sm` … `--radius-3xl` |

La rampa de grises entera (`--gray-50` … `--gray-950`) se redefine con los grises cálidos
del portfolio, así que cualquier token derivado que no esté en la tabla cae igualmente en
la paleta correcta.

Tipografía: **Space Mono** para la interfaz y **Syne** para los títulos, cargadas con
`next/font` en `layout.tsx` en lugar de Inter. El tamaño base baja de 14 a 13 px porque
Space Mono es bastante más ancho y el dashboard se quedaba sin sitio.

### Tema claro

El portfolio es oscuro y el arranque por defecto también lo es (`<ZenProvider colorScheme="dark">`),
pero Umami deja cambiar de tema en preferencias y romper esa opción sería peor que
adaptarla. El tema claro es una variante "papel": fondo `#f2f0ea` y el acid oscurecido a
`#759401` para mantener el contraste AA sobre fondo claro.

Es solo el valor por defecto: si ya elegiste tema, gana el tuyo.

---

## Gráficos

### Por qué hizo falta Tailwind

Evil Charts está escrito sobre shadcn/ui, que a su vez necesita Tailwind. Umami consume el
CSS **ya compilado** de react-zen y no ejecuta Tailwind en la aplicación, así que hay que
añadirlo — pero sin preflight, porque el reset global chocaría con react-zen.

Y hay un detalle que costó una regresión: son **dos compilaciones distintas de Tailwind**, y
cada una ordena sus utilidades por su cuenta. Con las nuestras cargando al final, un
`.hidden` nuestro le ganaba por orden de aparición al `.lg\:flex` de react-zen y la barra
lateral desaparecía en escritorio.

La solución está en [`src/app/tailwind.css`](../src/app/tailwind.css): las utilidades
propias van a una capa `charts` declarada **antes** que la `utilities` de react-zen. Donde
ambas coinciden manda la interfaz de Umami; los gráficos siguen teniendo las clases que
solo existen en nuestra compilación. Por eso ese archivo se importa el primero de todos.

El mismo archivo mapea los tokens de react-zen a los nombres que espera shadcn
(`--color-background`, `--color-border`, `--color-primary`…), así que los componentes de
Evil Charts heredan el tema acid sin tocar ni una línea de sus archivos.

### La arquitectura

Los trece componentes que pintan gráficos siguen hablando el formato de datos de Chart.js.
No se ha tocado ninguno: la conversión ocurre en un solo sitio.

```
13 consumidores  →  BarChart / PieChart / DistributionBarChart
                         ↓
                    lib/chart-data.ts   (datasets de Chart.js → filas de Recharts)
                         ↓
                    components/evilcharts/   (Evil Charts, sin modificar)
                         ↓
                    Recharts
```

`lib/chart-data.ts` traduce entre los dos modelos: Chart.js usa una lista de datasets con
su propio array de puntos, Recharts una fila por posición del eje y una columna por serie.

Dos decisiones que conviene conocer antes de tocar nada:

- **Las series se alinean por índice, no por etiqueta.** `generateTimeSeries` ya rellena
  todos los datasets con el mismo eje temporal, huecos incluidos, así que la posición es
  fiable y evita reordenar fechas ya formateadas según el idioma.
- **Las claves de serie son sintéticas** (`s0`, `s1`, `c0`…) y la etiqueta real va aparte.
  Evil Charts mete la clave dentro de nombres de propiedades CSS e identificadores SVG, y
  las etiquetas de verdad son URLs y valores UTM con espacios y barras que no sobrevivirían.

### El eje temporal

Chart.js parseaba el eje de fechas por su cuenta con una escala `timeseries`. Recharts trata
el eje como categorías de texto, así que la fecha hay que reconstruirla (`parseAxisDate`, en
`BarChart.tsx`): primero desde la fecha cruda de la API, y donde `generateTimeSeries` rellenó
un hueco — que viene sin fecha — reparseando la etiqueta con el patrón fijo de `DATE_FORMATS`.

Sin eso, el gráfico de eventos por horas reventaba con `RangeError: Invalid time value`.

### Qué se ve

- **Barras**: la serie principal en acid sólido, la segunda con la trama diagonal de Evil
  Charts. La textura diferencia las series por algo más que el color, que es lo que salva el
  gráfico en impresión y con daltonismo.
- **Esquinas a cero**, contra la recomendación habitual de redondear el extremo de la barra.
  Es deliberado: todo el lenguaje visual del portfolio es de radio cero y redondear solo las
  barras cantaría.
- **Rejilla** solo en el eje de valores, en `--border-default`.
- **Tooltip** de Evil Charts con el formato de Umami: fecha larga en el idioma activo, y
  números con `formatLongNumber` / `formatLongCurrency`.
- **Leyenda**: se mantiene la de Umami, no la de Evil Charts, porque es la que permite
  ocultar varias series a la vez — de eso vive el informe de eventos.

### La paleta de series

En `lib/constants.ts`, con una variante por tema.

`THEME_COLORS.primary` y `.secondary` son dos pasos del acid y pintan la pareja
visitantes/vistas: es una rampa de un solo tono porque son dos medidas anidadas, no dos
categorías sueltas.

`CHART_COLORS_BY_THEME` son las 12 series categóricas (navegadores, países, dispositivos,
UTM…). Están generadas en OKLCH y **verificadas**, no elegidas a ojo:

- claridad dentro de la banda del modo (0,48–0,67 en oscuro; 0,43–0,77 en claro),
- croma por encima del suelo para que ninguna lea como gris,
- contraste ≥ 3:1 contra el fondo,
- separación entre vecinas bajo deuteranopía y tritanopía por encima de ΔE 11.

**El orden importa**: la claridad alterna entre posiciones contiguas, y esa diferencia es la
que sobrevive al daltonismo cuando el tono no basta. Si se reordena la lista o se añaden
colores, hay que volver a validarla.

---

## Informe PDF de la vista general

El botón **Exportar informe** de la vista general de cada web genera un PDF con lo que
hay en pantalla y con los mismos filtros: intervalo de fechas, zona horaria, filtros,
segmento, cohorte y "excluir rebote".

Incluye la cabecera con el periodo y los filtros aplicados, las cinco métricas con su
variación respecto al periodo anterior, el gráfico de visitantes y vistas con su tabla, las
diez primeras filas de **todas** las pestañas de los cuatro paneles (no solo de la que esté
abierta) y el mapa de calor de tráfico semanal.

Cómo funciona:

- [`WebsiteReport.tsx`](../src/components/report/WebsiteReport.tsx) no hace consultas
  propias: usa los mismos hooks que la pantalla, que leen los filtros de la URL. Lo que ya
  está en caché no se vuelve a pedir.
- [`ReportButton.tsx`](../src/components/input/ReportButton.tsx) lo monta oculto en un
  portal, espera a que carguen todas sus partes y llama a `window.print()`. El usuario elige
  "Guardar como PDF"; el nombre propuesto sale de `document.title`
  ("Informe de tráfico - Mi web - 2026-10-10 - 2026-11-09").
- [`report-print.css`](../src/components/report/report-print.css) oculta el resto de la
  app solo mientras `<html>` lleva la clase `umami-report-printing`, así que un Ctrl+P
  normal sobre el panel no cambia. También fuerza `color-scheme: light`: con el tema
  oscuro, Chrome pintaba de negro los márgenes de la página.
- La lógica sin React (serie temporal, variaciones, escala del eje, texto de los
  intervalos) está en [`lib/report.ts`](../src/lib/report.ts), con tests.
- Si el intervalo va de medianoche a medianoche, la cabecera muestra solo fechas; si no
  ("últimas 24 horas"), también la hora. El periodo anterior que calcula Umami
  (`getCompareDate`) acaba un minuto tarde (el de "hoy" va de ayer a las 00:01 a hoy a
  las 00:00); en la cabecera se descuenta ese minuto para no mostrar un día de más.
- Ningún gráfico se separa de su leyenda ni de su título al cambiar de página. La tabla
  diaria tampoco se parte si cabe en una página (hasta un mes); las más largas continúan
  en la siguiente.

El informe usa la variante "papel" del tema, con colores fijos: sale igual con el tema
oscuro o con el claro. Las etiquetas nuevas solo están traducidas en `en-US` y `es-ES`; en el
resto de idiomas salen en inglés
([`useFallbackMessage`](../src/components/hooks/useFallbackMessage.ts)).

En el PDF, las rutas de las tablas de Páginas (ruta, URL, entrada y salida) son enlaces a su
página en la web.

---

## Enlace de cada ruta a su página

En las tablas de Páginas, al pasar el ratón por una ruta aparece un icono ↗ que abre esa
página de la web en una pestaña nueva (`https://<dominio de la web><ruta>`). El clic en la
ruta sigue filtrando el panel, como en upstream. También está en la pestaña URL, que no
tiene filtro.

- [`lib/page-url.ts`](../src/lib/page-url.ts) monta la URL con el dominio configurado en la
  web, con tests. Pega la ruta al origen en vez de resolverla, para que una ruta como
  `//otra-web.com` no acabe enlazando a otro dominio.
- `FilterLink` ya tenía ese icono, pero no salía nunca: esperaba un `domain` en cada fila que
  la API no manda. Ahora `MetricLabel` lo saca de `useWebsite()`.
- El icono se muestra con CSS ([`FilterLink.module.css`](../src/components/common/FilterLink.module.css))
  en lugar de con `onMouseOver`: aparece también al llegar con el teclado y siempre en
  pantallas táctiles, que antes no tenían forma de usarlo. Lo mismo vale para el icono de
  los sitios de referencia.

---

## Desarrollo en local

Umami necesita Postgres. Si tienes Docker:

```bash
docker run -d --name umami-pg -e POSTGRES_PASSWORD=umami -e POSTGRES_USER=umami \
  -e POSTGRES_DB=umami -p 5433:5432 postgres:17
```

Si no lo tienes, `embedded-postgres` levanta un Postgres portable en espacio de usuario sin
pedir permisos de administrador.

En cualquiera de los dos casos:

```bash
cat > .env <<'EOF'
DATABASE_URL=postgresql://umami:umami@localhost:5433/umami
APP_SECRET=desarrollo-local
EOF

pnpm install
pnpm build-db           # cliente de Prisma
pnpm update-db          # migraciones
pnpm seed-data -- --days 45
pnpm dev                # admin / umami
```

---

## Mantenimiento

### Traer cambios de upstream

```bash
git remote add upstream https://github.com/umami-software/umami.git   # una sola vez
git fetch upstream
git merge upstream/main
```

Archivos **nuevos** (nunca dan conflicto): `src/app/theme-alexalvarez.css`,
`src/app/tailwind.css`, `src/lib/chart-data.ts`, `src/components/evilcharts/`,
`components.json`, `src/components/report/`, `src/components/input/ReportButton.tsx`,
`src/lib/report.ts`, `src/lib/page-url.ts`, `src/components/hooks/useFallbackMessage.ts`,
`src/components/common/FilterLink.module.css`.

Archivos de upstream **modificados**, que es donde puede haber conflictos:

| Archivo | Qué se cambió |
| --- | --- |
| `src/app/layout.tsx` | fuentes, orden de imports de CSS, `theme-color` |
| `src/app/Providers.tsx` | `colorScheme="dark"`, fuera el adaptador de Chart.js |
| `src/app/global.css` | quitado el bloque `:root` que ahora vive en el tema |
| `src/components/charts/*` | reescritos sobre Evil Charts |
| `src/components/metrics/Legend.tsx` | tipo propio en lugar del `LegendItem` de Chart.js |
| `src/lib/constants.ts` | `THEME_COLORS` y `CHART_COLORS` |
| `src/lib/colors.ts` | `getThemeColors` con colores planos |
| `src/lib/utils.ts` | helper `cn` que esperan shadcn y Evil Charts |
| `src/index.ts` | exports de los gráficos |
| `postcss.config.js` · `biome.json` | Tailwind v4 y sus directivas |
| `src/app/(main)/websites/[websiteId]/WebsiteControls.tsx` | prop `allowReport` y el botón del informe |
| `src/app/(main)/websites/[websiteId]/WebsitePage.tsx` | activa `allowReport` en la vista general |
| `src/components/messages.ts` · `public/intl/messages/{en-US,es-ES}.json` | etiquetas del informe y «Abrir página» |
| `src/components/common/FilterLink.tsx` | icono ↗ por CSS, prop `filter` y etiqueta accesible |
| `src/components/metrics/MetricLabel.tsx` | URL de la página de cada ruta, también en la pestaña URL |
| `vitest.config.ts` | `css.postcss: {}`: Vite no entiende el `postcss.config.js` de Next y los tests de componentes con CSS fallaban |

Se eliminaron `Chart.tsx`, `ChartTooltip.tsx` y `BubbleChart.tsx`. Los dos primeros eran la
capa de Chart.js; `BubbleChart` no lo usaba nadie y dependía de ellos. Si upstream vuelve a
usarlo habrá que portarlo a Recharts (`ScatterChart` + `ZAxis`).

### Actualizar componentes de Evil Charts

```bash
npx shadcn@latest add @evilcharts/recharts-bar-chart --overwrite
```

`src/components/evilcharts/` es código de terceros sin modificar y está excluido de Biome en
`biome.json`, así que se puede reinstalar entero sin pelearse con el formateo.
