// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import { ArrowUpRightIcon } from '@heroicons/react/16/solid'
import clsx from 'clsx'
import { Link } from './link'

const primaryText = 'text-zinc-950 dark:text-white'

const linkStyles = {
  underline: [
    primaryText,
    'underline decoration-zinc-950/50 dark:decoration-white/50 data-hover:decoration-zinc-950 dark:data-hover:decoration-white',
  ],
  action:
    'inline-flex items-center gap-1.5 text-base/6 font-medium text-accent-600 hover:text-accent-700 sm:text-sm/6 dark:text-accent-400 dark:hover:text-accent-300',
}

const newTab = { target: '_blank', rel: 'noreferrer' }

export function Text({ className, ...props }: React.ComponentPropsWithoutRef<'p'>) {
  return (
    <p
      data-slot="text"
      {...props}
      className={clsx(className, 'text-zinc-500 dark:text-zinc-400 text-base/6 sm:text-sm/6')}
    />
  )
}

export function TextLink({
  action = false,
  external = false,
  className,
  children,
  ...props
}: { action?: boolean; external?: boolean } & React.ComponentPropsWithoutRef<typeof Link>) {
  return (
    <Link {...(external && newTab)} {...props} className={clsx(className, linkStyles[action ? 'action' : 'underline'])}>
      {children}
      {external && (
        <>
          <ArrowUpRightIcon className="size-4 shrink-0 fill-current" />
          <span className="sr-only">(opens in a new tab)</span>
        </>
      )}
    </Link>
  )
}

export function Strong({ className, ...props }: React.ComponentPropsWithoutRef<'strong'>) {
  return <strong {...props} className={clsx(className, 'font-medium', primaryText)} />
}

export function Code({ className, ...props }: React.ComponentPropsWithoutRef<'code'>) {
  return (
    <code
      {...props}
      className={clsx(
        className,
        'px-0.5 rounded-sm border border-zinc-950/10 dark:border-white/20 bg-zinc-950/2.5 dark:bg-white/5',
        'font-medium text-sm sm:text-[0.8125rem]',
        primaryText
      )}
    />
  )
}
