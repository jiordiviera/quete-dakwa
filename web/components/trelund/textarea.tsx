// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import React, { forwardRef } from 'react'

const wrapper = {
  layout: 'relative block w-full',
  background: 'before:absolute before:inset-px before:rounded-[calc(var(--radius-lg)-1px)] before:shadow-sm before:bg-white dark:before:hidden',
  focus: [
    'after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-inset after:ring-transparent',
    'sm:focus-within:after:ring-2 sm:focus-within:after:ring-accent-500',
  ],
  disabled: 'has-data-disabled:opacity-50 has-data-disabled:before:shadow-none has-data-disabled:before:bg-zinc-950/5',
}

const field = {
  layout: 'relative block h-full w-full appearance-none rounded-lg focus:outline-hidden',
  padding: 'py-[calc(--spacing(2.5)-1px)] px-[calc(--spacing(3.5)-1px)] sm:py-[calc(--spacing(1.5)-1px)] sm:px-[calc(--spacing(3)-1px)]',
  typography: 'text-base/6 sm:text-sm/6 text-zinc-950 placeholder:text-zinc-500',
  background: 'bg-transparent',
  border: 'border border-zinc-950/10 data-hover:border-zinc-950/20',
  invalid: 'data-invalid:border-red-500 data-invalid:data-hover:border-red-500',
  disabled: 'disabled:border-zinc-950/20',
  dark: [
    'dark:text-white dark:bg-white/5 dark:border-white/10 dark:data-hover:border-white/20',
    'dark:data-invalid:border-red-600 dark:data-invalid:data-hover:border-red-600',
    'dark:disabled:bg-white/2.5 dark:disabled:border-white/15 dark:data-hover:disabled:border-white/15',
  ],
}

type TextareaProps = { className?: string; resizable?: boolean } & Omit<Headless.TextareaProps, 'as' | 'className'>

export const Textarea = forwardRef(function Textarea(
  { className, resizable = true, ...props }: TextareaProps,
  ref: React.ForwardedRef<HTMLTextAreaElement>
) {
  return (
    <span data-slot="control" className={clsx(className, Object.values(wrapper))}>
      <Headless.Textarea ref={ref} {...props} className={clsx(Object.values(field), resizable ? 'resize-y' : 'resize-none')} />
    </span>
  )
})
