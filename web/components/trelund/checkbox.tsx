// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import type React from 'react'
import { CheckIcon, MinusIcon } from '@heroicons/react/16/solid'

export function CheckboxGroup({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      data-slot="control"
      {...props}
      className={clsx(
        className,
        'space-y-3 has-data-[slot=description]:space-y-6',
        'has-data-[slot=description]:**:data-[slot=label]:font-medium'
      )}
    />
  )
}

const fieldGrid = 'grid gap-x-4 gap-y-1 grid-cols-[1.125rem_1fr] sm:grid-cols-[1rem_1fr]'

const fieldColumns = '*:data-[slot=control]:col-start-1 *:data-[slot=label]:col-start-2 *:data-[slot=description]:col-start-2'

const fieldRows = '*:data-[slot=control]:row-start-1 *:data-[slot=label]:row-start-1 *:data-[slot=description]:row-start-2'

const controlOffset = '*:data-[slot=control]:mt-0.75 sm:*:data-[slot=control]:mt-1'

export function CheckboxField({ className, ...props }: { className?: string } & Omit<Headless.FieldProps, 'as' | 'className'>) {
  return (
    <Headless.Field
      data-slot="field"
      {...props}
      className={clsx(className, fieldGrid, fieldColumns, fieldRows, controlOffset, 'has-data-[slot=description]:**:data-[slot=label]:font-medium')}
    />
  )
}

type CheckboxColors = {
  mark: string
  background: string
  border: string
  dark?: Partial<Omit<CheckboxColors, 'dark'>>
}

const withOpacity = (color: string, percent: number) => `color-mix(in oklab, ${color} ${percent}%, transparent)`

const palette = (hue: string) => (shade: number) => `var(--color-${hue}-${shade})`

const accent = (shade: number) => `var(--accent-${shade},var(--color-blue-${shade}))`

const zinc = palette('zinc')

const white = 'var(--color-white)'

function whiteMark(color: (shade: number) => string, background: number, border: number, opacity = 90): CheckboxColors {
  return { mark: white, background: color(background), border: withOpacity(color(border), opacity) }
}

function darkMark(color: (shade: number) => string, background: number, border: number): CheckboxColors {
  return { mark: color(950), background: color(background), border: withOpacity(color(border), 80) }
}

const darkCheckbox = whiteMark(zinc, 900, 950)

const whiteCheckbox = { mark: zinc(900), background: white, border: withOpacity(zinc(950), 15) }

const colors = {
  'dark/zinc': { ...darkCheckbox, dark: { background: zinc(600) } },
  'dark/white': { ...darkCheckbox, dark: whiteCheckbox },
  white: whiteCheckbox,
  dark: darkCheckbox,
  zinc: whiteMark(zinc, 600, 700),
  red: whiteMark(palette('red'), 600, 700),
  orange: whiteMark(palette('orange'), 500, 600),
  amber: darkMark(palette('amber'), 400, 500),
  yellow: darkMark(palette('yellow'), 300, 400),
  lime: darkMark(palette('lime'), 300, 400),
  green: whiteMark(palette('green'), 600, 700),
  emerald: whiteMark(palette('emerald'), 600, 700),
  teal: whiteMark(palette('teal'), 600, 700),
  cyan: darkMark(palette('cyan'), 300, 400),
  sky: whiteMark(palette('sky'), 500, 600, 80),
  blue: whiteMark(palette('blue'), 600, 700),
  accent: whiteMark(accent, 600, 700),
  indigo: whiteMark(palette('indigo'), 500, 600),
  violet: whiteMark(palette('violet'), 500, 600),
  purple: whiteMark(palette('purple'), 500, 600),
  fuchsia: whiteMark(palette('fuchsia'), 500, 600),
  pink: whiteMark(palette('pink'), 500, 600),
  rose: whiteMark(palette('rose'), 500, 600),
} satisfies Record<string, CheckboxColors>

type Color = keyof typeof colors

function cssVariables(colors: CheckboxColors) {
  return {
    '--checkbox-mark': colors.mark,
    '--checkbox-fill': colors.background,
    '--checkbox-border': colors.border,
    '--checkbox-dark-mark': colors.dark?.mark,
    '--checkbox-dark-fill': colors.dark?.background,
    '--checkbox-dark-border': colors.dark?.border,
  } as React.CSSProperties
}

const themeColors = [
  '[--mark-color:var(--checkbox-mark)] [--checked-background:var(--checkbox-fill)] [--checked-border:var(--checkbox-border)]',
  'dark:[--mark-color:var(--checkbox-dark-mark,var(--checkbox-mark))]',
  'dark:[--checked-background:var(--checkbox-dark-fill,var(--checkbox-fill))]',
  'dark:[--checked-border:var(--checkbox-dark-border,var(--checkbox-border))]',
]

const layout = 'relative isolate flex items-center justify-center size-4.5 sm:size-4 rounded-[0.3125rem]'

const background = [
  'before:absolute before:-z-10 before:inset-0 before:rounded-[calc(0.3125rem-1px)]',
  'before:shadow-sm before:bg-white',
]

const highlight = [
  'after:absolute after:inset-0 after:rounded-[calc(0.3125rem-1px)]',
  'after:shadow-[inset_0_1px_--theme(--color-white/15%)]',
]

const border = 'border border-zinc-950/15 group-data-hover:border-zinc-950/30'

const checked = [
  'group-data-checked:bg-(--checked-border) group-data-checked:before:bg-(--checked-background)',
  'group-data-checked:border-transparent group-data-hover:group-data-checked:border-transparent',
]

const dark = [
  'dark:bg-white/5 dark:border-white/15 dark:group-data-hover:border-white/30',
  'dark:before:hidden dark:after:hidden dark:after:-inset-px dark:after:rounded-[0.3125rem]',
]

const darkChecked = [
  'dark:group-data-checked:bg-(--checked-background) dark:group-data-checked:after:block',
  'dark:group-data-checked:border-white/5 dark:group-data-hover:group-data-checked:border-white/5',
]

const focus = 'group-data-focus:outline-accent-500 group-data-focus:outline-2 group-data-focus:outline-offset-2'

const disabled = [
  'group-data-disabled:opacity-50 group-data-disabled:bg-zinc-950/5 group-data-disabled:border-zinc-950/25',
  'group-data-disabled:before:bg-transparent group-data-disabled:[--mark-color:var(--color-zinc-950)]/50',
  'dark:group-data-disabled:bg-white/2.5 dark:group-data-disabled:border-white/20',
  'dark:group-data-disabled:[--mark-color:var(--color-white)]/50 dark:group-data-checked:group-data-disabled:after:hidden',
]

const forcedColors = [
  'forced-colors:[--checked-background:Highlight] dark:forced-colors:[--checked-background:Highlight]',
  'forced-colors:[--mark-color:HighlightText] dark:forced-colors:[--mark-color:HighlightText]',
  'forced-colors:group-data-disabled:[--mark-color:Highlight] dark:forced-colors:group-data-disabled:[--mark-color:Highlight]',
]

const box = [layout, background, highlight, border, checked, dark, darkChecked, focus, disabled, forcedColors, themeColors]

type CheckboxProps = {
  color?: Color
  className?: string
} & Omit<Headless.CheckboxProps, 'as' | 'className'>

export function Checkbox({ color = 'accent', className, ...props }: CheckboxProps) {
  return (
    <Headless.Checkbox data-slot="control" {...props} className={clsx(className, 'group inline-flex focus:outline-hidden')}>
      <span style={cssVariables(colors[color])} className={clsx(box)}>
        <CheckIcon className="size-4 sm:size-3.5 text-(--mark-color) opacity-0 group-data-checked:opacity-100 group-data-indeterminate:hidden" />
        <MinusIcon className="hidden size-4 sm:size-3.5 text-(--mark-color) opacity-0 group-data-checked:opacity-100 group-data-indeterminate:block" />
      </span>
    </Headless.Checkbox>
  )
}
