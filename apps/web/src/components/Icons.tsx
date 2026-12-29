import type { SVGProps } from 'react'

function base(props: SVGProps<SVGSVGElement>) {
  return {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props,
  }
}

export function IconBack(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M15 5 8 12l7 7" />
    </svg>
  )
}

export function IconLocate(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2" />
    </svg>
  )
}

export function IconSearch(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </svg>
  )
}

export function IconRide(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  )
}

export function IconReceipt(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M7 3.5h10a1 1 0 0 1 1 1V21l-2.2-1.4L13.5 21 11 19.4 8.2 21 6 19.6 4.5 21V4.5a1 1 0 0 1 1-1H7Z" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  )
}

export function IconPerson(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19.2c1.2-3 3.4-4.4 6.5-4.4s5.3 1.4 6.5 4.4" />
    </svg>
  )
}

export function IconPickup(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)} viewBox="0 0 24 24">
      <path d="M12 21s6.2-5.4 6.2-10.1A6.2 6.2 0 0 0 5.8 10.9C5.8 15.6 12 21 12 21Z" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10.6" r="2.1" fill="#fff" stroke="none" />
    </svg>
  )
}

export function IconDropoff(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)} viewBox="0 0 24 24">
      <path d="M7 21V4.5" />
      <path d="M7 5.2h9.2l-1.8 3.3 1.8 3.3H7" fill="currentColor" />
    </svg>
  )
}

export function IconShare(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="7" cy="12" r="2.2" />
      <circle cx="17" cy="7" r="2.2" />
      <circle cx="17" cy="17" r="2.2" />
      <path d="m9 11 6-3.2M9 13l6 3.2" />
    </svg>
  )
}
