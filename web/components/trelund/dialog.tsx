// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
'use client'

import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import type React from 'react'
import { useModalStackPosition } from './modal-stack'
import { Text } from './text'

const widths = {
  xs: 'sm:max-w-xs',
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl',
  '2xl': 'sm:max-w-2xl',
  '3xl': 'sm:max-w-3xl',
  '4xl': 'sm:max-w-4xl',
  '5xl': 'sm:max-w-5xl',
}

const enterLeave = 'transition duration-200 motion-reduce:duration-0 data-enter:ease-out data-leave:ease-in'

const backdrop = clsx(enterLeave, 'fixed inset-0 bg-zinc-950/25 focus:outline-0 data-closed:opacity-0 dark:bg-zinc-950/50')

const stackedLevel = [
  'origin-top transform-gpu transition-[translate,scale] duration-200 ease-out motion-reduce:transition-none',
  'sm:translate-y-[calc(var(--stack-depth)*-1rem)] sm:scale-[calc(1-0.04*var(--stack-depth))]',
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-t-3xl after:bg-zinc-950/30 after:opacity-[calc(var(--stack-cover,0)*0.5)] dark:after:bg-zinc-950/50 sm:after:rounded-2xl',
  'after:transition-opacity after:duration-200 motion-reduce:after:transition-none',
]

const panel = [
  'w-full min-w-0 [--gutter:--spacing(6)] p-(--gutter) max-sm:pb-[calc(var(--gutter)+env(safe-area-inset-bottom))]',
  'rounded-t-3xl bg-white shadow-lg ring-1 ring-zinc-950/10 sm:rounded-2xl dark:bg-zinc-900 dark:ring-white/10 forced-colors:outline',
  enterLeave,
  'will-change-transform data-closed:translate-y-12 data-closed:opacity-0 sm:data-closed:translate-y-0 sm:data-closed:scale-95',
]

type DialogProps = {
  size?: keyof typeof widths
  className?: string
  children: React.ReactNode
} & Omit<Headless.DialogProps, 'as' | 'className'>

export function Dialog({ size = 'lg', className, children, ...props }: DialogProps) {
  const { depth, cover, isBase, inStack } = useModalStackPosition('dialog')
  const stackVariables = { '--stack-depth': depth, '--stack-cover': cover } as React.CSSProperties

  return (
    <Headless.Dialog {...props} className="fixed inset-0 z-50" inert={depth > 0 || undefined}>
      {isBase && <Headless.DialogBackdrop transition className={backdrop} />}

      <div className="fixed inset-0 w-screen pt-6 sm:pt-0 overflow-y-auto">
        <div
          className={clsx(
            'grid min-h-full grid-rows-[1fr_auto] justify-items-center sm:p-4',
            inStack ? 'sm:grid-rows-[12vh_auto_1fr]' : 'sm:grid-rows-[1fr_auto_3fr]'
          )}
        >
          <div style={stackVariables} className={clsx(widths[size], 'relative row-start-2 w-full min-w-0 sm:mb-auto', stackedLevel)}>
            <Headless.DialogPanel transition className={clsx(className, panel)}>
              {children}
            </Headless.DialogPanel>
          </div>
        </div>
      </div>
    </Headless.Dialog>
  )
}

export function DialogTitle({ className, ...props }: { className?: string } & Omit<Headless.DialogTitleProps, 'as' | 'className'>) {
  return (
    <Headless.DialogTitle
      {...props}
      className={clsx(className, 'font-semibold text-zinc-950 dark:text-white text-lg/6 sm:text-base/6 text-balance')}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: { className?: string } & Omit<Headless.DescriptionProps<typeof Text>, 'as' | 'className'>) {
  return <Headless.Description as={Text} {...props} className={clsx(className, 'mt-2 text-pretty')} />
}

export function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div {...props} className={clsx(className, 'mt-6')} />
}

export function DialogActions({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={clsx(className, 'mt-8 flex flex-col-reverse sm:flex-row items-center justify-end gap-3 *:w-full sm:*:w-auto')}
    />
  )
}
