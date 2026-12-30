// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import React, { forwardRef } from 'react'

const groupIcon = [
  '*:data-[slot=icon]:pointer-events-none *:data-[slot=icon]:absolute *:data-[slot=icon]:z-10 *:data-[slot=icon]:text-zinc-500',
  '*:data-[slot=icon]:top-3 *:data-[slot=icon]:size-5 sm:*:data-[slot=icon]:top-2.5 sm:*:data-[slot=icon]:size-4',
  'dark:*:data-[slot=icon]:text-zinc-400',
]

const leadingIcon = [
  '[&>[data-slot=icon]:first-child]:left-3 sm:[&>[data-slot=icon]:first-child]:left-2.5',
  'has-[>[data-slot=icon]:first-child]:[&_input]:pl-10 sm:has-[>[data-slot=icon]:first-child]:[&_input]:pl-8',
]

const trailingIcon = [
  '[&>[data-slot=icon]:last-child]:right-3 sm:[&>[data-slot=icon]:last-child]:right-2.5',
  'has-[>[data-slot=icon]:last-child]:[&_input]:pr-10 sm:has-[>[data-slot=icon]:last-child]:[&_input]:pr-8',
]

export function InputGroup({ className, children }: React.ComponentPropsWithoutRef<'span'>) {
  return (
    <span data-slot="control" className={clsx(className, 'relative isolate block', groupIcon, leadingIcon, trailingIcon)}>
      {children}
    </span>
  )
}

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
  layout: 'relative block w-full appearance-none rounded-lg focus:outline-hidden',
  padding: 'py-[calc(--spacing(2.5)-1px)] px-[calc(--spacing(3.5)-1px)] sm:py-[calc(--spacing(1.5)-1px)] sm:px-[calc(--spacing(3)-1px)]',
  typography: 'text-base/6 sm:text-sm/6 text-zinc-950 placeholder:text-zinc-500',
  background: 'bg-transparent',
  border: 'border border-zinc-950/10 data-hover:border-zinc-950/20',
  invalid: 'data-invalid:border-red-500 data-invalid:data-hover:border-red-500',
  disabled: 'data-disabled:border-zinc-950/20',
  dark: [
    'dark:scheme-dark dark:text-white dark:bg-white/5 dark:border-white/10 dark:data-hover:border-white/20',
    'dark:data-invalid:border-red-600 dark:data-invalid:data-hover:border-red-600',
    'dark:data-disabled:bg-white/2.5 dark:data-disabled:border-white/15 dark:data-hover:data-disabled:border-white/15',
  ],
}

const datePicker = [
  '[&::-webkit-date-and-time-value]:min-h-[1.5em]',
  '[&::-webkit-datetime-edit]:inline-flex [&::-webkit-datetime-edit]:p-0 [&::-webkit-datetime-edit-fields-wrapper]:p-0',
  '[&::-webkit-datetime-edit-day-field]:p-0',
  '[&::-webkit-datetime-edit-month-field]:p-0',
  '[&::-webkit-datetime-edit-year-field]:p-0',
  '[&::-webkit-datetime-edit-hour-field]:p-0',
  '[&::-webkit-datetime-edit-minute-field]:p-0',
  '[&::-webkit-datetime-edit-second-field]:p-0',
  '[&::-webkit-datetime-edit-millisecond-field]:p-0',
  '[&::-webkit-datetime-edit-meridiem-field]:p-0',
]

const dateTypes = ['date', 'datetime-local', 'month', 'time', 'week']
type DateType = (typeof dateTypes)[number]

type InputProps = {
  className?: string
  type?: 'email' | 'number' | 'password' | 'search' | 'tel' | 'text' | 'url' | DateType
} & Omit<Headless.InputProps, 'as' | 'className'>

export const Input = forwardRef(function Input(
  { className, ...props }: InputProps,
  ref: React.ForwardedRef<HTMLInputElement>
) {
  const isDate = props.type !== undefined && dateTypes.includes(props.type)

  return (
    <span data-slot="control" className={clsx(className, Object.values(wrapper))}>
      <Headless.Input ref={ref} {...props} className={clsx(isDate && datePicker, Object.values(field))} />
    </span>
  )
})
