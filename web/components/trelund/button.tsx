// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import React, { forwardRef } from 'react'
import { Link } from './link'

type Colors = {
  text: string
  background: string
  border: string
  borderHover?: string
  hoverOverlay: string
  icon: string
  iconHover?: string
}

type ButtonColors = Colors & {
  dark?: Partial<Pick<Colors, 'text' | 'background' | 'hoverOverlay' | 'icon' | 'iconHover'>>
}

const withOpacity = (color: string, percent: number) => `color-mix(in oklab, ${color} ${percent}%, transparent)`

const white = 'var(--color-white)'

function whiteText(background: string, border: string, icon: string, iconHover: string, borderOpacity = 90): ButtonColors {
  return {
    text: white,
    background,
    border: withOpacity(border, borderOpacity),
    hoverOverlay: withOpacity(white, 10),
    icon,
    iconHover,
  }
}

function darkText(text: string, background: string, border: string, icon: string, iconHover?: string): ButtonColors {
  return { text, background, border: withOpacity(border, 80), hoverOverlay: withOpacity(white, 25), icon, iconHover }
}

const whiteIcon = { icon: withOpacity(white, 60), iconHover: withOpacity(white, 80) }

const darkButton = {
  text: white,
  background: 'var(--color-zinc-900)',
  border: withOpacity('var(--color-zinc-950)', 90),
  hoverOverlay: withOpacity(white, 10),
  icon: 'var(--color-zinc-400)',
  iconHover: 'var(--color-zinc-300)',
} satisfies ButtonColors

const lightButton = {
  text: 'var(--color-zinc-950)',
  background: 'white',
  border: withOpacity('var(--color-zinc-950)', 10),
  borderHover: withOpacity('var(--color-zinc-950)', 15),
  hoverOverlay: withOpacity('var(--color-zinc-950)', 2.5),
  icon: 'var(--color-zinc-500)',
  iconHover: 'var(--color-zinc-700)',
} satisfies ButtonColors

const colors = {
  'dark/zinc': { ...darkButton, dark: { background: 'var(--color-zinc-600)', hoverOverlay: withOpacity(white, 5) } },
  light: {
    ...lightButton,
    dark: {
      text: white,
      background: 'var(--color-zinc-800)',
      hoverOverlay: withOpacity(white, 5),
      icon: 'var(--color-zinc-500)',
      iconHover: 'var(--color-zinc-400)',
    },
  },
  'dark/white': {
    ...darkButton,
    dark: {
      text: 'var(--color-zinc-950)',
      background: 'white',
      hoverOverlay: withOpacity('var(--color-zinc-950)', 5),
      icon: 'var(--color-zinc-500)',
      iconHover: 'var(--color-zinc-400)',
    },
  },
  dark: { ...darkButton, dark: { background: 'var(--color-zinc-800)', hoverOverlay: withOpacity(white, 5) } },
  white: {
    ...lightButton,
    icon: 'var(--color-zinc-400)',
    iconHover: 'var(--color-zinc-500)',
    dark: { hoverOverlay: withOpacity('var(--color-zinc-950)', 5) },
  },
  zinc: {
    ...whiteText('var(--color-zinc-600)', 'var(--color-zinc-700)', 'var(--color-zinc-400)', 'var(--color-zinc-300)'),
    dark: { hoverOverlay: withOpacity(white, 5) },
  },
  indigo: whiteText('var(--color-indigo-500)', 'var(--color-indigo-600)', 'var(--color-indigo-300)', 'var(--color-indigo-200)'),
  cyan: darkText('var(--color-cyan-950)', 'var(--color-cyan-300)', 'var(--color-cyan-400)', 'var(--color-cyan-500)'),
  red: whiteText('var(--color-red-600)', 'var(--color-red-700)', 'var(--color-red-300)', 'var(--color-red-200)'),
  orange: whiteText('var(--color-orange-500)', 'var(--color-orange-600)', 'var(--color-orange-300)', 'var(--color-orange-200)'),
  amber: darkText('var(--color-amber-950)', 'var(--color-amber-400)', 'var(--color-amber-500)', 'var(--color-amber-600)'),
  yellow: darkText('var(--color-yellow-950)', 'var(--color-yellow-300)', 'var(--color-yellow-400)', 'var(--color-yellow-600)', 'var(--color-yellow-700)'),
  lime: darkText('var(--color-lime-950)', 'var(--color-lime-300)', 'var(--color-lime-400)', 'var(--color-lime-600)', 'var(--color-lime-700)'),
  green: { ...whiteText('var(--color-green-600)', 'var(--color-green-700)', '', ''), ...whiteIcon },
  emerald: { ...whiteText('var(--color-emerald-600)', 'var(--color-emerald-700)', '', ''), ...whiteIcon },
  teal: { ...whiteText('var(--color-teal-600)', 'var(--color-teal-700)', '', ''), ...whiteIcon },
  sky: { ...whiteText('var(--color-sky-500)', 'var(--color-sky-600)', '', '', 80), ...whiteIcon },
  blue: whiteText('var(--color-blue-600)', 'var(--color-blue-700)', 'var(--color-blue-400)', 'var(--color-blue-300)'),
  // Akwa: taxi-yellow with dark text, not white on yellow.
  accent: darkText('var(--color-asphalte)', 'var(--accent-500)', 'var(--accent-700)', 'var(--color-asphalte)'),
  violet: whiteText('var(--color-violet-500)', 'var(--color-violet-600)', 'var(--color-violet-300)', 'var(--color-violet-200)'),
  purple: whiteText('var(--color-purple-500)', 'var(--color-purple-600)', 'var(--color-purple-300)', 'var(--color-purple-200)'),
  fuchsia: whiteText('var(--color-fuchsia-500)', 'var(--color-fuchsia-600)', 'var(--color-fuchsia-300)', 'var(--color-fuchsia-200)'),
  pink: whiteText('var(--color-pink-500)', 'var(--color-pink-600)', 'var(--color-pink-300)', 'var(--color-pink-200)'),
  rose: whiteText('var(--color-rose-500)', 'var(--color-rose-600)', 'var(--color-rose-300)', 'var(--color-rose-200)'),
} satisfies Record<string, ButtonColors>

function cssVariables(colors: ButtonColors): React.CSSProperties {
  const variables: Record<string, string | undefined> = {
    '--button-text': colors.text,
    '--button-background': colors.background,
    '--button-border': colors.border,
    '--button-border-hover': colors.borderHover,
    '--button-hover-overlay': colors.hoverOverlay,
    '--button-icon': colors.icon,
    '--button-icon-hover': colors.iconHover,
    '--button-dark-text': colors.dark?.text,
    '--button-dark-background': colors.dark?.background,
    '--button-dark-hover-overlay': colors.dark?.hoverOverlay,
    '--button-dark-icon': colors.dark?.icon,
    '--button-dark-icon-hover': colors.dark?.iconHover,
  }
  return Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== undefined)) as React.CSSProperties
}

const focusRing = 'focus:not-data-focus:outline-hidden data-focus:outline-2 data-focus:outline-offset-2 data-focus:outline-accent-500'

const base = [
  'relative isolate inline-flex justify-center items-baseline gap-x-2',
  'border rounded-md',
  'font-titre font-bold text-lg/6 tracking-wide min-h-11',
  'py-[calc(--spacing(2.5)-1px)] px-[calc(--spacing(3.5)-1px)]',
  'sm:px-4',
  focusRing,
  'data-disabled:opacity-50',
]

const iconSlot = [
  '*:data-[slot=icon]:shrink-0 *:data-[slot=icon]:size-5 sm:*:data-[slot=icon]:size-4',
  '*:data-[slot=icon]:self-center *:data-[slot=icon]:-mx-0.5 *:data-[slot=icon]:my-0.5 sm:*:data-[slot=icon]:my-1',
  '*:data-[slot=icon]:text-(--icon) forced-colors:[--icon:ButtonText] forced-colors:data-hover:[--icon:ButtonText]',
]

const neutralIcon =
  '[--icon:var(--color-zinc-500)] data-hover:[--icon:var(--color-zinc-700)] data-active:[--icon:var(--color-zinc-700)] dark:data-hover:[--icon:var(--color-zinc-400)] dark:data-active:[--icon:var(--color-zinc-400)]'

const solidColors = [
  'text-(--button-text) dark:text-[var(--button-dark-text,var(--button-text))]',
  '[--bg:var(--button-background)] dark:[--bg:var(--button-dark-background,var(--button-background))]',
  '[--border:var(--button-border)] data-hover:[--border:var(--button-border-hover,var(--button-border))] data-active:[--border:var(--button-border-hover,var(--button-border))]',
  '[--overlay:var(--button-hover-overlay)] dark:[--overlay:var(--button-dark-hover-overlay,var(--button-hover-overlay))]',
  '[--icon:var(--button-icon)] data-hover:[--icon:var(--button-icon-hover,var(--button-icon))] data-active:[--icon:var(--button-icon-hover,var(--button-icon))]',
  'dark:[--icon:var(--button-dark-icon,var(--button-icon))] dark:data-hover:[--icon:var(--button-dark-icon-hover,var(--button-icon-hover,var(--button-icon)))] dark:data-active:[--icon:var(--button-dark-icon-hover,var(--button-icon-hover,var(--button-icon)))]',
]

const solidBorder = 'border-transparent bg-(--border) dark:border-white/5 dark:bg-(--bg)'

const solidBackgroundLayer =
  'before:-z-10 before:absolute before:inset-0 before:rounded-[calc(var(--radius-lg)-1px)] before:bg-(--bg) before:shadow-sm data-disabled:before:shadow-none dark:before:hidden'

const solidHighlightLayer = [
  'after:-z-10 after:absolute after:inset-0 dark:after:-inset-px',
  'after:rounded-[calc(var(--radius-lg)-1px)] dark:after:rounded-lg',
  'after:shadow-[inset_0_1px_--theme(--color-white/15%)] data-disabled:after:shadow-none',
  'data-hover:after:bg-(--overlay) data-active:after:bg-(--overlay)',
]

const variants = {
  solid: [solidColors, solidBorder, solidBackgroundLayer, solidHighlightLayer],
  outline: [
    'border-zinc-950/10 text-zinc-950 data-hover:bg-zinc-950/2.5 data-active:bg-zinc-950/2.5',
    'dark:border-white/15 dark:text-white dark:data-hover:bg-white/5 dark:data-active:bg-white/5',
    neutralIcon,
  ],
  plain: [
    'border-transparent text-zinc-950 data-hover:bg-zinc-950/5 data-active:bg-zinc-950/5',
    'dark:text-white dark:data-hover:bg-white/10 dark:data-active:bg-white/10',
    neutralIcon,
  ],
}

type ButtonProps = (
  | { color?: keyof typeof colors; outline?: never; plain?: never }
  | { color?: never; outline: true; plain?: never }
  | { color?: never; outline?: never; plain: true }
) & { className?: string; children: React.ReactNode } & (
    | ({ href?: never } & Omit<Headless.ButtonProps, 'as' | 'className'>)
    | ({ href: string } & Omit<React.ComponentPropsWithoutRef<typeof Link>, 'className'>)
  )

export const Button = forwardRef(function Button(
  { color, outline, plain, className, style, children, ...props }: ButtonProps,
  ref: React.ForwardedRef<HTMLElement>
) {
  const variant: keyof typeof variants = outline ? 'outline' : plain ? 'plain' : 'solid'
  const classes = clsx(className, base, iconSlot, variants[variant])
  const styles = variant === 'solid' ? { ...cssVariables(colors[color ?? 'accent']), ...style } : style

  if (typeof props.href === 'string') {
    return (
      <Link {...props} style={styles} className={classes} ref={ref as React.ForwardedRef<HTMLAnchorElement>}>
        <TouchTarget>{children}</TouchTarget>
      </Link>
    )
  }

  return (
    <Headless.Button {...props} style={styles} className={clsx(classes, 'cursor-default')} ref={ref}>
      <TouchTarget>{children}</TouchTarget>
    </Headless.Button>
  )
})

export function TouchTarget({ children }: { children: React.ReactNode }) {
  return (
    <>
      <span aria-hidden="true" className="absolute top-1/2 left-1/2 -translate-1/2 size-[max(100%,2.75rem)] pointer-fine:hidden" />
      {children}
    </>
  )
}
