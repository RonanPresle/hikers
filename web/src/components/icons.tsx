import type { ReactNode } from 'react'

// Lucide icons (https://lucide.dev), inlined at the design system's stroke width.
function Icon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export function MountainIcon({ size }: { size: number }) {
  return <Icon size={size}><path d="m8 3 4 8 5-5 5 15H2L8 3z" /></Icon>
}

export function UserIcon({ size }: { size: number }) {
  return <Icon size={size}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Icon>
}

export function EyeIcon({ size }: { size: number }) {
  return (
    <Icon size={size}>
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  )
}

export function UserRoundIcon({ size }: { size: number }) {
  return <Icon size={size}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Icon>
}
