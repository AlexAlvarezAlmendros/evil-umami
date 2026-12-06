/**
 * URL pública de una ruta de la web (`/blog/hola` → `https://midominio.com/blog/hola`),
 * para enlazar las rutas de las tablas de Páginas con la página real.
 *
 * Devuelve `null` si no hay dominio, si la ruta no empieza por `/` (vacía,
 * "(none)") o si el resultado no es una URL http(s) válida. La ruta se pega
 * al origen en lugar de resolverla con `new URL(path, origin)`: así una ruta
 * como `//otra-web.com` sigue siendo una ruta de esta web y no un enlace a
 * otro dominio.
 */
export function getPageUrl(domain?: string | null, path?: string | null): string | null {
  const host = domain?.trim();

  if (!host || !path?.startsWith('/')) {
    return null;
  }

  const origin = (/^https?:\/\//i.test(host) ? host : `https://${host}`).replace(/\/+$/, '');

  try {
    const url = new URL(`${origin}${path}`);

    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
