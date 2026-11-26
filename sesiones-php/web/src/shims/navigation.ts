import { useLocation, useNavigate } from 'react-router'

/** Equivalentes de next/navigation sobre react-router. */
export function useRouter() {
  const navigate = useNavigate()
  return {
    push: (to: string) => navigate(to),
    replace: (to: string) => navigate(to, { replace: true }),
    refresh: () => window.dispatchEvent(new Event('app:refresh')),
    back: () => navigate(-1),
  }
}

export function usePathname() {
  return useLocation().pathname
}
