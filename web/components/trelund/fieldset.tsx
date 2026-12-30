// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import type React from 'react'

type HeadlessProps<T> = { className?: string } & Omit<T, 'as' | 'className'>

const base = 'text-base/6 sm:text-sm/6 data-disabled:opacity-50'

const afterLabel = '[&>[data-slot=label]+[data-slot=description]]:mt-1 [&>[data-slot=label]+[data-slot=control]]:mt-3'
const afterDescription = '[&>[data-slot=description]+[data-slot=control]]:mt-3'
const afterControl = '[&>[data-slot=control]+[data-slot=error]]:mt-3 [&>[data-slot=control]+[data-slot=description]]:mt-3'

const fieldsetSpacing = '[&>*+[data-slot=control]]:mt-6 *:data-[slot=text]:mt-1'

export function Fieldset({ className, ...props }: HeadlessProps<Headless.FieldsetProps>) {
  return <Headless.Fieldset {...props} className={clsx(className, fieldsetSpacing)} />
}

export function Legend({ className, ...props }: HeadlessProps<Headless.LegendProps>) {
  return (
    <Headless.Legend
      data-slot="legend"
      {...props}
      className={clsx(className, base, 'font-semibold text-zinc-950 dark:text-white')}
    />
  )
}

export function FieldGroup({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  return <div data-slot="control" {...props} className={clsx(className, 'space-y-8')} />
}

export function Field({ className, ...props }: HeadlessProps<Headless.FieldProps>) {
  return <Headless.Field {...props} className={clsx(className, afterLabel, afterDescription, afterControl, '*:data-[slot=label]:font-medium')} />
}

export function Label({
  className,
  required = false,
  children,
  ...props
}: { required?: boolean; children?: React.ReactNode } & HeadlessProps<Omit<Headless.LabelProps, 'children'>>) {
  return (
    <Headless.Label data-slot="label" {...props} className={clsx(className, base, 'text-zinc-950 select-none dark:text-white')}>
      {children}
      {required && (
        <span aria-hidden="true" className="text-red-500">
          {' '}
          *
        </span>
      )}
    </Headless.Label>
  )
}

export function Description({ className, ...props }: HeadlessProps<Headless.DescriptionProps>) {
  return (
    <Headless.Description
      data-slot="description"
      {...props}
      className={clsx(className, base, 'text-zinc-500 dark:text-zinc-400')}
    />
  )
}

export function ErrorMessage({ className, ...props }: HeadlessProps<Headless.DescriptionProps>) {
  return (
    <Headless.Description
      data-slot="error"
      {...props}
      className={clsx(className, base, 'text-red-600 dark:text-red-500')}
    />
  )
}
