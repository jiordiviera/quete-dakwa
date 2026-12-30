// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import type React from 'react'

type Colors = {
  background: string
  border: string
  dot: string
}

type RadioColors = Colors & { dark?: Partial<Colors> }

const withOpacity = (color: string, percent: number) => `color-mix(in oklab, ${color} ${percent}%, transparent)`

const white = 'var(--color-white)'

function whiteDot(background: string, border: string, borderOpacity = 90): RadioColors {
  return { background, border: withOpacity(border, borderOpacity), dot: white }
}

function darkDot(background: string, border: string, dot: string): RadioColors {
  return { background, border: withOpacity(border, 80), dot }
}

const darkRadio = whiteDot('var(--color-zinc-900)', 'var(--color-zinc-950)')

const lightRadio = {
  background: white,
  border: withOpacity('var(--color-zinc-950)', 15),
  dot: 'var(--color-zinc-900)',
} satisfies RadioColors

const colors = {
  'dark/zinc': { ...darkRadio, dark: { background: 'var(--color-zinc-600)' } },
  'dark/white': { ...darkRadio, dark: lightRadio },
  white: lightRadio,
  dark: darkRadio,
  zinc: whiteDot('var(--color-zinc-600)', 'var(--color-zinc-700)'),
  red: whiteDot('var(--color-red-600)', 'var(--color-red-700)'),
  orange: whiteDot('var(--color-orange-500)', 'var(--color-orange-600)'),
  amber: darkDot('var(--color-amber-400)', 'var(--color-amber-500)', 'var(--color-amber-950)'),
  yellow: darkDot('var(--color-yellow-300)', 'var(--color-yellow-400)', 'var(--color-yellow-950)'),
  lime: darkDot('var(--color-lime-300)', 'var(--color-lime-400)', 'var(--color-lime-950)'),
  green: whiteDot('var(--color-green-600)', 'var(--color-green-700)'),
  emerald: whiteDot('var(--color-emerald-600)', 'var(--color-emerald-700)'),
  teal: whiteDot('var(--color-teal-600)', 'var(--color-teal-700)'),
  cyan: darkDot('var(--color-cyan-300)', 'var(--color-cyan-400)', 'var(--color-cyan-950)'),
  sky: whiteDot('var(--color-sky-500)', 'var(--color-sky-600)', 80),
  blue: whiteDot('var(--color-blue-600)', 'var(--color-blue-700)'),
  accent: whiteDot('var(--accent-600,var(--color-blue-600))', 'var(--accent-700,var(--color-blue-700))'),
  indigo: whiteDot('var(--color-indigo-500)', 'var(--color-indigo-600)'),
  violet: whiteDot('var(--color-violet-500)', 'var(--color-violet-600)'),
  purple: whiteDot('var(--color-purple-500)', 'var(--color-purple-600)'),
  fuchsia: whiteDot('var(--color-fuchsia-500)', 'var(--color-fuchsia-600)'),
  pink: whiteDot('var(--color-pink-500)', 'var(--color-pink-600)'),
  rose: whiteDot('var(--color-rose-500)', 'var(--color-rose-600)'),
} satisfies Record<string, RadioColors>

type Color = keyof typeof colors

function cssVariables(colors: RadioColors): React.CSSProperties {
  const variables: Record<string, string | undefined> = {
    '--radio-fill': colors.background,
    '--radio-border': colors.border,
    '--radio-dot': colors.dot,
    '--radio-dark-fill': colors.dark?.background,
    '--radio-dark-border': colors.dark?.border,
    '--radio-dark-dot': colors.dark?.dot,
  }
  return Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== undefined)) as React.CSSProperties
}

const themeColors = [
  '[--checked-background:var(--radio-fill)] dark:[--checked-background:var(--radio-dark-fill,var(--radio-fill))]',
  '[--checked-border:var(--radio-border)] dark:[--checked-border:var(--radio-dark-border,var(--radio-border))]',
  '[--checked-dot-color:var(--radio-dot)] dark:[--checked-dot-color:var(--radio-dark-dot,var(--radio-dot))]',
]

const layout = 'relative isolate flex shrink-0 rounded-full size-4.75 sm:size-4.25'

const background = [
  'before:absolute before:-z-10 before:inset-0 before:rounded-full',
  'before:shadow-sm before:bg-white',
]

const highlight = [
  'after:absolute after:inset-0 after:rounded-full',
  'after:shadow-[inset_0_1px_--theme(--color-white/15%)]',
]

const border = 'border border-zinc-950/15 group-data-hover:border-zinc-950/30'

const checked = [
  'group-data-checked:bg-(--checked-border) group-data-checked:before:bg-(--checked-background)',
  'group-data-checked:border-transparent group-data-hover:group-data-checked:border-transparent',
]

const dark = [
  'dark:bg-white/5 dark:border-white/15 dark:group-data-hover:border-white/30',
  'dark:before:hidden dark:after:hidden dark:after:-inset-px dark:after:rounded-full',
]

const darkChecked = [
  'dark:group-data-checked:bg-(--checked-background) dark:group-data-checked:after:block',
  'dark:group-data-checked:border-white/5 dark:group-data-hover:group-data-checked:border-white/5',
]

const dotColor = [
  '[--dot-color:transparent] group-data-hover:[--dot-color:var(--color-zinc-900)]/10',
  'dark:group-data-hover:[--dot-color:var(--color-zinc-700)]',
  'group-data-checked:[--dot-color:var(--checked-dot-color)]',
  'group-data-hover:group-data-checked:[--dot-color:var(--checked-dot-color)]',
  'dark:group-data-hover:group-data-checked:[--dot-color:var(--checked-dot-color)]',
]

const focus = 'group-data-focus:outline group-data-focus:outline-accent-500 group-data-focus:outline-2 group-data-focus:outline-offset-2'

const disabled = [
  'group-data-disabled:opacity-50 group-data-disabled:bg-zinc-950/5 group-data-disabled:border-zinc-950/25',
  'group-data-disabled:before:bg-transparent group-data-disabled:[--checked-dot-color:var(--color-zinc-950)]/50',
  'dark:group-data-disabled:bg-white/2.5 dark:group-data-disabled:border-white/20',
  'dark:group-data-disabled:[--checked-dot-color:var(--color-white)]/50 dark:group-data-checked:group-data-disabled:after:hidden',
]

const control = [layout, background, highlight, border, checked, dark, darkChecked, dotColor, focus, disabled, themeColors]

const dot = [
  'size-full rounded-full bg-(--dot-color) bg-clip-padding border-[4.5px] border-transparent',
  'forced-colors:border-[Canvas]',
  'forced-colors:group-data-checked:border-[Highlight]',
]

export function RadioGroup({
  className,
  ...props
}: { className?: string } & Omit<Headless.RadioGroupProps, 'as' | 'className'>) {
  return (
    <Headless.RadioGroup
      data-slot="control"
      {...props}
      className={clsx(
        className,
        'space-y-3 has-data-[slot=description]:space-y-6',
        '**:data-[slot=label]:font-normal',
        'has-data-[slot=description]:**:data-[slot=label]:font-medium'
      )}
    />
  )
}

const fieldGrid = 'grid gap-x-4 gap-y-1 grid-cols-[1.125rem_1fr] sm:grid-cols-[1rem_1fr]'

const fieldColumns = '*:data-[slot=control]:col-start-1 *:data-[slot=label]:col-start-2 *:data-[slot=description]:col-start-2'

const fieldRows = '*:data-[slot=control]:row-start-1 *:data-[slot=label]:row-start-1 *:data-[slot=description]:row-start-2'

const controlOffset = '*:data-[slot=control]:mt-0.75 sm:*:data-[slot=control]:mt-1'

export function RadioField({
  className,
  ...props
}: { className?: string } & Omit<Headless.FieldProps, 'as' | 'className'>) {
  return (
    <Headless.Field
      data-slot="field"
      {...props}
      className={clsx(className, fieldGrid, fieldColumns, fieldRows, controlOffset, 'has-data-[slot=description]:**:data-[slot=label]:font-medium')}
    />
  )
}

export function Radio({
  color = 'accent',
  className,
  ...props
}: { color?: Color; className?: string } & Omit<Headless.RadioProps, 'as' | 'className' | 'children'>) {
  return (
    <Headless.Radio data-slot="control" {...props} className={clsx(className, 'group inline-flex focus:outline-hidden')}>
      <span style={cssVariables(colors[color])} className={clsx(control)}>
        <span className={clsx(dot)} />
      </span>
    </Headless.Radio>
  )
}
