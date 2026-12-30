// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
import * as Headless from '@headlessui/react'
import React, { forwardRef } from 'react'
import NextLink from 'next/link'

// Swap the <a> for your router's link component, see the Installation page of the documentation.
type LinkProps = { href: string } & React.ComponentPropsWithoutRef<'a'>

export const Link = forwardRef(function Link(props: LinkProps, ref: React.ForwardedRef<HTMLAnchorElement>) {
  return (
    <Headless.DataInteractive>
      <NextLink {...props} ref={ref} />
    </Headless.DataInteractive>
  )
})
