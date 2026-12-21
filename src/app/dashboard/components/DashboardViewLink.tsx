import Link from 'next/link'
import type { ReactNode } from 'react'

// Next's native history integration updates useSearchParams without remounting
// the account's editor on every view switch or gallery page change.
export const showDashboardView = (href: string) => {
  window.history.pushState(null, '', href)
  window.scrollTo({ top: 0 })
}

export default function DashboardViewLink({
  href,
  label,
  children,
  className,
}: {
  href: string
  label: string
  children?: ReactNode
  className: string
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={label}
      title={label}
      className={className}
      onNavigate={(event) => {
        event.preventDefault()
        showDashboardView(href)
      }}
    >
      {children ?? label}
    </Link>
  )
}
