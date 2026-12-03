/**
 * Navegación "completa". En el sitio real recarga la página; en la demo (vista previa)
 * navega dentro de la app, porque la demo vive en una sola página.
 */
type Win = Window & { __appNavigate?: (url: string) => void; __appReload?: () => void; __siteOrigin?: string; __currentPath?: string }
const w = () => window as Win

export function hardNavigate(url: string) {
  const nav = w().__appNavigate
  if (nav) nav(url)
  else window.location.href = url
}

export function hardReload() {
  const r = w().__appReload
  if (r) r()
  else window.location.reload()
}

/** Dominio público para mostrar y copiar links. */
export function siteOrigin() {
  return w().__siteOrigin ?? window.location.origin
}

/** URL actual "pública" (para compartir). */
export function currentUrl() {
  const o = w().__siteOrigin
  return o ? o + (w().__currentPath ?? '') : window.location.href
}
