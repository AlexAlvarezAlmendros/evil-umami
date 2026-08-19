<div align="center">

# evil-umami

**Umami con otra piel: la estética de alexalvarez.dev y los gráficos cambiados de Chart.js a Recharts + Evil Charts.**

[![Fork de umami](https://img.shields.io/badge/fork%20de-umami--software%2Fumami-4dd4ac)](https://github.com/umami-software/umami)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-lightgrey)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-PostgreSQL-000000)](package.json)
[![Evil Charts](https://img.shields.io/badge/gr%C3%A1ficos-Recharts%20%2B%20Evil%20Charts-8e75f8)](https://github.com/x0rz-fr/evil-charts)

</div>

---

Este repositorio es un **fork personal de [Umami](https://github.com/umami-software/umami)** —la
plataforma de analítica web sin cookies y self-hosted— con dos cambios propios y ninguna intención
de divergir en lo demás: para qué sirve el producto, cómo se instala y cómo se opera, manda la
[documentación oficial](https://umami.is/docs/).

Corre en producción en `analiticas.alexalvarez.dev`, dando servicio a mis sitios.

## Qué cambia respecto a upstream

El trabajo vive en la rama **[`feat/rediseno-alexalvarez`](../../tree/feat/rediseno-alexalvarez)**,
y está documentado en `docs/rediseno-alexalvarez.md` dentro de esa rama.

**1 · La estética entra por los tokens, no por los componentes.** Un fichero nuevo reescribe las
custom properties de `@umami/react-zen` —superficies, texto, bordes, acento *acid*, radio cero— y
con eso cambia la aplicación entera sin tocar un solo componente. Space Mono para la interfaz y
Syne para los títulos, en lugar de Inter. El tema claro se conserva como variante «papel» para no
romper el selector de preferencias.

**2 · Los gráficos pasan a Recharts + Evil Charts.** Los trece componentes que pintan gráficos
**no se tocan**: siguen hablando el formato de Chart.js y la conversión a filas de Recharts ocurre
en un único sitio (`lib/chart-data.ts`). El eje temporal se reconstruye a mano, porque Chart.js lo
parseaba por su cuenta y Recharts trata el eje como categorías de texto. Se eliminan `Chart.tsx`,
`ChartTooltip.tsx` y `BubbleChart.tsx`, que ya no usaba nadie.

Dos detalles que costaron más de lo que parece:

- **Tailwind tuvo que entrar sin romper react-zen.** Evil Charts necesita Tailwind, que Umami no
  ejecutaba. Se añade Tailwind v4 sin *preflight* y con sus utilidades en una capa que se resuelve
  **antes** que la de react-zen: son dos compilaciones distintas y, cargando al final, un `.hidden`
  nuestro le ganaba por orden de aparición al `.lg:flex` de react-zen y la barra lateral
  desaparecía en escritorio.
- **La paleta de series está generada en OKLCH y verificada**: banda de claridad, suelo de croma,
  contraste ≥ 3:1 y separación entre colores vecinos comprobada bajo daltonismo. No es una lista de
  colores elegidos a ojo.

## Instalar y operar

Igual que Umami. Requisitos: Node.js 18.18+ y PostgreSQL 12.14+.

```bash
git clone https://github.com/AlexAlvarezAlmendros/evil-umami.git
cd evil-umami
pnpm install
echo "DATABASE_URL=postgresql://usuario:clave@localhost:5432/mibase" > .env
pnpm build
pnpm start          # http://localhost:3000
```

También hay `Dockerfile` y `docker-compose.yml`, igual que en upstream. La guía completa
—actualizaciones, variables de entorno, despliegue— está en [umami.is/docs](https://umami.is/docs/).

## Sincronizar con upstream

```bash
git remote add upstream https://github.com/umami-software/umami.git
git fetch upstream
git merge upstream/master
```

`master` se mantiene lo más cerca posible de upstream precisamente para que esto siga siendo
barato; el rediseño está aislado en su rama y concentrado en la capa de tokens y en un único
adaptador de datos de gráficos.

## Licencia

MIT, como el proyecto original — ver [LICENSE](LICENSE). Umami es marca y obra de
[umami-software](https://github.com/umami-software); este fork no está afiliado ni respaldado por
el proyecto.
