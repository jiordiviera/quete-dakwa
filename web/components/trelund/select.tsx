// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import React, { forwardRef } from 'react'
import { ChevronUpDownIcon } from '@heroicons/react/16/solid'

const wrapper = {
  layout: 'group relative block w-full',
  background: 'before:absolute before:inset-px before:rounded-[calc(var(--radius-lg)-1px)] before:shadow-sm before:bg-white dark:before:hidden',
  focus: [
    'after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-inset after:ring-transparent',
    'has-data-focus:after:ring-2 has-data-focus:after:ring-accent-500',
  ],
  disabled: 'has-data-disabled:opacity-50 has-data-disabled:before:shadow-none has-data-disabled:before:bg-zinc-950/5',
}

const field = {
  layout: 'relative block w-full appearance-none rounded-lg focus:outline-hidden',
  padding: 'py-[calc(--spacing(2.5)-1px)] sm:py-[calc(--spacing(1.5)-1px)]',
  typography: 'text-base/6 sm:text-sm/6 text-zinc-950 [&_optgroup]:font-semibold',
  background: 'bg-transparent',
  border: 'border border-zinc-950/10 data-hover:border-zinc-950/20',
  invalid: 'data-invalid:border-red-500 data-invalid:data-hover:border-red-500',
  disabled: 'data-disabled:opacity-100 data-disabled:border-zinc-950/20',
  dark: [
    'dark:text-white dark:*:text-white dark:bg-white/5 dark:*:bg-zinc-800 dark:border-white/10 dark:data-hover:border-white/20',
    'dark:data-invalid:border-red-600 dark:data-invalid:data-hover:border-red-600',
    'dark:data-disabled:bg-white/2.5 dark:data-disabled:border-white/15 dark:data-hover:data-disabled:border-white/15',
  ],
}

const padding = {
  single: 'pl-[calc(--spacing(3.5)-1px)] pr-[calc(--spacing(10)-1px)] sm:pl-[calc(--spacing(3)-1px)] sm:pr-[calc(--spacing(9)-1px)]',
  multiple: 'sm:px-[calc(--spacing(3)-1px)] px-[calc(--spacing(3.5)-1px)]',
}

const chevron = {
  wrapper: 'absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none',
  icon: [
    'size-5 sm:size-4 text-zinc-500 dark:text-zinc-400',
    'group-has-data-disabled:text-zinc-600 forced-colors:text-[CanvasText]',
  ],
}


type SelectProps = { className?: string } & Omit<Headless.SelectProps, 'as' | 'className'>

export const Select = forwardRef(function Select(
  { className, multiple, ...props }: SelectProps,
  ref: React.ForwardedRef<HTMLSelectElement>
) {
  return (
    <span data-slot="control" className={clsx(className, Object.values(wrapper))}>
      <Headless.Select
        ref={ref}
        multiple={multiple}
        {...props}
        className={clsx(Object.values(field), multiple ? padding.multiple : padding.single)}
      />
      {!multiple && (
        <span className={chevron.wrapper}>
          <ChevronUpDownIcon className={clsx(chevron.icon)} />
        </span>
      )}
    </span>
  )
})
