// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import type React from 'react'

export function SwitchGroup({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div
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

const fieldGrid = 'grid gap-x-8 gap-y-1 grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto]'

const fieldColumns = '*:data-[slot=control]:col-start-2 *:data-[slot=label]:col-start-1 *:data-[slot=description]:col-start-1'

const fieldRows = '*:data-[slot=label]:row-start-1 *:data-[slot=description]:row-start-2'

const controlAlignment = '*:data-[slot=control]:self-start sm:*:data-[slot=control]:mt-0.5'

export function SwitchField({ className, ...props }: { className?: string } & Omit<Headless.FieldProps, 'as' | 'className'>) {
  return (
    <Headless.Field
      data-slot="field"
      {...props}
      className={clsx(className, fieldGrid, fieldColumns, fieldRows, controlAlignment, 'has-data-[slot=description]:**:data-[slot=label]:font-medium')}
    />
  )
}

type SwitchColors = {
  background: string
  ring: string
  thumb: string
  thumbRing: string
  thumbShadow: string
  dark?: Partial<Pick<SwitchColors, 'background' | 'ring' | 'thumb' | 'thumbRing'>>
}

const withOpacity = (color: string, percent: number) => `color-mix(in oklab, ${color} ${percent}%, transparent)`

const palette = (hue: string) => (shade: number) => `var(--color-${hue}-${shade})`


const zinc = palette('zinc')

const black = 'var(--color-black)'

function whiteThumb(color: (shade: number) => string, ring: number, background: number, opacity = 90): SwitchColors {
  return {
    background: color(background),
    ring: withOpacity(color(ring), opacity),
    thumb: 'white',
    thumbRing: withOpacity(color(ring), opacity),
    thumbShadow: withOpacity(color(900), 20),
  }
}

function darkThumb(color: (shade: number) => string, ring: number, background: number): SwitchColors {
  return {
    background: color(background),
    ring: withOpacity(color(ring), 80),
    thumb: color(950),
    thumbRing: 'transparent',
    thumbShadow: 'transparent',
  }
}

const darkSwitch = {
  background: zinc(900),
  ring: withOpacity(zinc(950), 90),
  thumb: 'white',
  thumbRing: withOpacity(zinc(950), 90),
  thumbShadow: withOpacity(black, 10),
} satisfies SwitchColors

const colors = {
  'dark/zinc': { ...darkSwitch, dark: { background: withOpacity('var(--color-white)', 25), thumbRing: withOpacity(zinc(700), 90) } },
  'dark/white': { ...darkSwitch, dark: { background: 'var(--color-white)', thumb: zinc(900), thumbRing: 'transparent' } },
  dark: { ...darkSwitch, dark: { ring: withOpacity('var(--color-white)', 15) } },
  zinc: { ...whiteThumb(zinc, 700, 600), thumbShadow: withOpacity(black, 10) },
  white: {
    background: 'white',
    ring: withOpacity(black, 15),
    thumb: zinc(950),
    thumbRing: 'transparent',
    thumbShadow: withOpacity(black, 10),
  },
  red: whiteThumb(palette('red'), 700, 600),
  orange: whiteThumb(palette('orange'), 600, 500),
  amber: darkThumb(palette('amber'), 500, 400),
  yellow: darkThumb(palette('yellow'), 400, 300),
  lime: darkThumb(palette('lime'), 400, 300),
  green: whiteThumb(palette('green'), 700, 600),
  emerald: whiteThumb(palette('emerald'), 600, 500),
  teal: whiteThumb(palette('teal'), 700, 600),
  cyan: darkThumb(palette('cyan'), 400, 300),
  sky: whiteThumb(palette('sky'), 600, 500, 80),
  blue: whiteThumb(palette('blue'), 700, 600),
  accent: { background: 'var(--accent-500)', ring: 'var(--accent-700)', thumb: 'var(--color-asphalte)', thumbRing: 'transparent', thumbShadow: 'transparent' },
  indigo: whiteThumb(palette('indigo'), 600, 500),
  violet: whiteThumb(palette('violet'), 600, 500),
  purple: whiteThumb(palette('purple'), 600, 500),
  fuchsia: whiteThumb(palette('fuchsia'), 600, 500),
  pink: whiteThumb(palette('pink'), 600, 500),
  rose: whiteThumb(palette('rose'), 600, 500),
} satisfies Record<string, SwitchColors>

type Color = keyof typeof colors

function cssVariables(colors: SwitchColors) {
  return {
    '--checked-track': colors.background,
    '--checked-track-ring': colors.ring,
    '--checked-thumb': colors.thumb,
    '--checked-thumb-ring': colors.thumbRing,
    '--checked-thumb-shadow': colors.thumbShadow,
    '--dark-checked-track': colors.dark?.background,
    '--dark-checked-track-ring': colors.dark?.ring,
    '--dark-checked-thumb': colors.dark?.thumb,
    '--dark-checked-thumb-ring': colors.dark?.thumbRing,
  } as React.CSSProperties
}

const themeColors = [
  '[--track-background:var(--checked-track)] dark:[--track-background:var(--dark-checked-track,var(--checked-track))]',
  '[--track-ring:var(--checked-track-ring)] dark:[--track-ring:var(--dark-checked-track-ring,transparent)]',
  '[--thumb-background:var(--checked-thumb)] dark:[--thumb-background:var(--dark-checked-thumb,var(--checked-thumb))]',
  '[--thumb-ring:var(--checked-thumb-ring)] dark:[--thumb-ring:var(--dark-checked-thumb-ring,var(--checked-thumb-ring))]',
  '[--thumb-shadow:var(--checked-thumb-shadow)]',
]

const trackLayout = [
  'group relative isolate inline-flex rounded-full p-[3px] cursor-default',
  'h-7 w-12',
]

const trackTransition = 'transition ease-in-out duration-0 data-changing:duration-200'

const trackBackground = [
  'bg-zinc-200 dark:bg-white/5',
  'ring-1 ring-inset ring-black/5 dark:ring-white/15',
  'data-hover:ring-black/15 dark:data-hover:ring-white/25',
]

const trackChecked = [
  'data-checked:bg-(--track-background) dark:data-checked:bg-(--track-background)',
  'data-checked:ring-(--track-ring) dark:data-checked:ring-(--track-ring)',
  'data-hover:data-checked:ring-(--track-ring) dark:data-hover:data-checked:ring-(--track-ring)',
]

const trackFocus = 'data-focus:outline-accent-500 data-focus:outline-2 data-focus:outline-offset-2 focus:not-data-focus:outline-hidden'

const trackDisabled = [
  'data-disabled:opacity-50',
  'data-disabled:bg-zinc-200 dark:data-disabled:bg-white/15',
  'data-disabled:data-checked:bg-zinc-200 dark:data-disabled:data-checked:bg-white/15',
  'data-disabled:data-checked:ring-black/5 dark:data-disabled:data-checked:ring-white/15',
]

const trackForcedColors = [
  'forced-colors:outline',
  'forced-colors:[--track-background:Highlight] dark:forced-colors:[--track-background:Highlight]',
]

const track = [trackLayout, trackTransition, trackBackground, trackChecked, trackFocus, trackDisabled, trackForcedColors, themeColors]

const thumbLayout = 'pointer-events-none relative inline-block rounded-full size-5.5'

const forcedColorsOutline = 'border border-transparent'

const thumbMotion = [
  'transition ease-in-out duration-200 translate-x-0',
  'group-data-checked:translate-x-5 motion-reduce:transition-none',
]

const thumbBackground = [
  'bg-white shadow-sm ring-1 ring-black/5',
  'group-data-checked:bg-(--thumb-background) group-data-checked:ring-(--thumb-ring)',
  'group-data-checked:shadow-(--thumb-shadow)',
]

const thumbDisabled = [
  'group-data-checked:group-data-disabled:bg-white',
  'group-data-checked:group-data-disabled:ring-black/5',
  'group-data-checked:group-data-disabled:shadow-sm',
]

const thumb = [thumbLayout, forcedColorsOutline, thumbMotion, thumbBackground, thumbDisabled]

type SwitchProps = {
  color?: Color
  className?: string
} & Omit<Headless.SwitchProps, 'as' | 'className' | 'children'>

export function Switch({ color = 'accent', className, style, ...props }: SwitchProps) {
  return (
    <Headless.Switch
      data-slot="control"
      {...props}
      style={{ ...cssVariables(colors[color]), ...style }}
      className={clsx(className, track)}
    >
      <span aria-hidden="true" className="absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2 pointer-fine:hidden" />
      <span aria-hidden="true" className={clsx(thumb)} />
    </Headless.Switch>
  )
}
