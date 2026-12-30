// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
'use client'

import clsx from 'clsx'
import type React from 'react'
import { useRef } from 'react'
import { Link } from './link'

export type Segment<T extends string> = {
  value: T
  label: string
  icon?: React.ComponentType<{ className?: string }>
  href?: string
  count?: number
}

const trays = {
  md: 'gap-0.5 rounded-xl p-1',
  sm: 'rounded-lg p-0.5',
}

const segments = {
  md: 'rounded-md px-3 py-1.5 text-base/6',
  sm: 'rounded-md px-3 py-1 text-base/5',
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  variant = 'segments',
  className,
  ...props
}: {
  value: T
  onChange?: (value: T) => void
  options: readonly Segment<T>[]
  size?: keyof typeof segments
  variant?: 'segments' | 'underline'
} & Omit<React.ComponentPropsWithoutRef<'div'>, 'onChange'>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const links = options.some((option) => option.href)
  const underline = variant === 'underline'
  const focusable = Math.max(
    options.findIndex((option) => option.value === value),
    0
  )

  function handleKeyDown(index: number, event: React.KeyboardEvent) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return

    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange?.(options[next]!.value)
    refs.current[next]?.focus()
  }

  const rootClass = clsx(
    className,
    underline
      ? 'flex gap-4 border-b border-zinc-950/10 dark:border-white/10'
      : [
          'inline-flex w-fit max-w-full items-center overflow-x-auto bg-zinc-950/5 ring-1 ring-zinc-200 [scrollbar-width:none] dark:bg-zinc-950 dark:ring-white/10 [&::-webkit-scrollbar]:hidden',
          trays[size],
        ]
  )

  const items = options.map((option, index) => {
    const current = value === option.value
    const segmentClass = clsx(
      'flex cursor-pointer items-center gap-1.5 font-titre font-bold min-h-11 whitespace-nowrap focus:outline-hidden focus-visible:outline-2 focus-visible:outline-accent-500',
      underline
        ? [
            '-mb-px border-b-2 pb-2 text-base/6 focus-visible:-outline-offset-2 sm:text-sm/6',
            current
              ? 'border-zinc-950 text-zinc-950 dark:border-white dark:text-white'
              : 'border-transparent text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
          ]
        : [
            segments[size],
            'focus-visible:-outline-offset-1',
            current
              ? 'bg-taxi text-asphalte shadow-sm dark:bg-taxi dark:text-asphalte'
              : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
          ]
    )
    const content = (
      <>
        {option.icon && <option.icon className="size-4 shrink-0" />}
        {option.label}
        {option.count ? <span className="text-zinc-500 tabular-nums">{option.count}</span> : null}
      </>
    )

    if (option.href) {
      return (
        <Link key={option.value} href={option.href} aria-current={current ? 'page' : undefined} className={segmentClass}>
          {content}
        </Link>
      )
    }

    return (
      <button
        key={option.value}
        ref={(element) => {
          refs.current[index] = element
        }}
        type="button"
        role="radio"
        aria-checked={current}
        tabIndex={index === focusable ? 0 : -1}
        onClick={() => onChange?.(option.value)}
        onKeyDown={(event) => handleKeyDown(index, event)}
        className={segmentClass}
      >
        {content}
      </button>
    )
  })

  return links ? (
    <nav {...props} className={rootClass}>
      {items}
    </nav>
  ) : (
    <div role="radiogroup" {...props} className={rootClass}>
      {items}
    </div>
  )
}
