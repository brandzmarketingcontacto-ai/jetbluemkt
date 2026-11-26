import { forwardRef } from 'react'
import { Link as RouterLink } from 'react-router'

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string }

/** Equivalente de next/link sobre react-router. */
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, target, ...rest }, ref) {
  if (target === '_blank' || /^(https?:|mailto:|tel:)/.test(href)) return <a ref={ref} href={href} target={target} {...rest} />
  return <RouterLink ref={ref} to={href} {...rest} />
})

export default Link
