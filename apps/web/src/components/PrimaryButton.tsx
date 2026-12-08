import type { ReactNode } from 'react'

export function PrimaryButton({
  children,
  disabled = false,
  onClick,
  type = 'button',
}: {
  children: ReactNode
  disabled?: boolean
  onClick?: () => void
  type?: 'button' | 'submit'
}) {
  return (
    <button type={type} className="btn-primary" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}
