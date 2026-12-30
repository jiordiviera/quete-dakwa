// Trelund 0.3.0 © 2026 Shopper Labs, MIT. See LICENSE.txt.
'use client'

import type React from 'react'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

export type ModalRenderProps<T> = {
  isOpen: boolean
  close: (value?: T) => void
}

export type ModalRender<T> = (props: ModalRenderProps<T>) => React.ReactNode

export type ModalStack = {
  open: <T = void>(render: ModalRender<T>) => Promise<T | undefined>
  close: (value?: unknown) => void
  closeAll: () => void
  size: number
}

type StackEntry = {
  id: number
  open: boolean
  pending?: boolean
  render: ModalRender<unknown>
  kind?: string
}

type StackSlot = {
  id: number
  kindsAbove: (string | undefined)[]
  isBase: boolean
  inStack: boolean
  maxDepth: number
  registerKind: (id: number, kind: string) => void
}

function isActive(entry: StackEntry) {
  return entry.open || entry.pending === true
}

const StackContext = createContext<ModalStack | null>(null)
const PositionContext = createContext<StackSlot>({
  id: 0,
  kindsAbove: [],
  isBase: true,
  inStack: false,
  maxDepth: 3,
  registerKind: () => {},
})

export function useModalStack() {
  const stack = useContext(StackContext)

  if (stack === null) {
    throw new Error('useModalStack() must be used within a <ModalStackProvider>.')
  }

  return stack
}

const useRegistrationEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function useModalStackPosition(kind: string) {
  const { id, kindsAbove, isBase, inStack, maxDepth, registerKind } = useContext(PositionContext)

  useRegistrationEffect(() => registerKind(id, kind), [registerKind, id, kind])

  return {
    depth: Math.min(kindsAbove.filter((above) => above === kind).length, maxDepth),
    cover: Math.min(kindsAbove.length, maxDepth),
    isBase,
    inStack,
  }
}

export function ModalStackProvider({
  children,
  maxDepth = 3,
  unmountDelay = 300,
}: {
  children: React.ReactNode
  maxDepth?: number
  unmountDelay?: number
}) {
  const [entries, setEntries] = useState<StackEntry[]>([])
  const nextId = useRef(0)
  const resolvers = useRef(new Map<number, (value: unknown) => void>())
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const pending = timers.current

    return () => {
      pending.forEach(clearTimeout)
      pending.clear()
    }
  }, [])

  // Headless UI drops aria-hidden on the page once a second dialog mounts, so it is re-asserted here.
  const hidden = useRef<Element[]>([])
  const openCount = entries.reduce((count, entry) => count + (entry.open ? 1 : 0), 0)

  useEffect(() => {
    if (openCount === 0) return

    hidden.current = Array.from(document.body.children).filter(
      (element) =>
        element.id !== 'headlessui-portal-root' &&
        !['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE'].includes(element.tagName) &&
        element.getAttribute('aria-hidden') !== 'true'
    )

    hidden.current.forEach((element) => element.setAttribute('aria-hidden', 'true'))

    return () => {
      hidden.current.forEach((element) => element.removeAttribute('aria-hidden'))
      hidden.current = []
    }
  }, [openCount])

  useEffect(() => {
    if (!entries.some((entry) => entry.pending)) return

    const frame = requestAnimationFrame(() =>
      setEntries((entries) =>
        entries.map((entry) => (entry.pending ? { ...entry, open: true, pending: false } : entry))
      )
    )

    return () => cancelAnimationFrame(frame)
  }, [entries])

  const close = useCallback(
    (id: number, value?: unknown) => {
      const ids = Array.from(resolvers.current.keys())
      const index = ids.indexOf(id)

      if (index === -1) return

      const closing = ids.slice(index)

      closing.forEach((entryId, offset) => {
        resolvers.current.get(entryId)?.(offset === 0 ? value : undefined)
        resolvers.current.delete(entryId)
      })

      setEntries((entries) =>
        entries.map((entry) => (closing.includes(entry.id) ? { ...entry, open: false, pending: false } : entry))
      )

      const timer = setTimeout(() => {
        timers.current.delete(timer)
        setEntries((entries) => entries.filter((entry) => !closing.includes(entry.id)))
      }, unmountDelay)

      timers.current.add(timer)
    },
    [unmountDelay]
  )

  const registerKind = useCallback((id: number, kind: string) => {
    setEntries((entries) =>
      entries.some((entry) => entry.id === id && entry.kind !== kind)
        ? entries.map((entry) => (entry.id === id ? { ...entry, kind } : entry))
        : entries
    )
  }, [])

  const open = useCallback(
    <T,>(render: ModalRender<T>) =>
      new Promise<T | undefined>((resolve) => {
        if (process.env.NODE_ENV !== 'production' && resolvers.current.size >= maxDepth) {
          console.warn(
            `Opening a modal ${resolvers.current.size + 1} levels deep. Stacks deeper than ${maxDepth} are hard to escape, use a dedicated page instead.`
          )
        }

        const id = ++nextId.current

        resolvers.current.set(id, (value) => resolve(value as T | undefined))

        // Mounted closed first, otherwise the browser skips the enter transition.
        setEntries((entries) => [...entries, { id, open: false, pending: true, render }])
      }),
    [maxDepth]
  )

  const stack = useMemo<ModalStack>(
    () => ({
      open,
      close: (value) => {
        const ids = Array.from(resolvers.current.keys())

        if (ids.length > 0) close(ids[ids.length - 1], value)
      },
      closeAll: () => {
        const [base] = resolvers.current.keys()

        if (base !== undefined) close(base)
      },
      size: openCount,
    }),
    [open, close, openCount]
  )

  return (
    <StackContext.Provider value={stack}>
      {children}
      {entries.map((entry, index) => (
        <PositionContext.Provider
          key={entry.id}
          value={{
            id: entry.id,
            kindsAbove: entries.slice(index + 1).flatMap((above) => (above.open ? [above.kind] : [])),
            isBase: index === 0 || (isActive(entry) && !entries.slice(0, index).some(isActive)),
            inStack: true,
            maxDepth,
            registerKind,
          }}
        >
          <StackedModal render={entry.render} isOpen={entry.open} close={(value) => close(entry.id, value)} />
        </PositionContext.Provider>
      ))}
    </StackContext.Provider>
  )
}

function StackedModal({ render, ...props }: ModalRenderProps<unknown> & { render: ModalRender<unknown> }) {
  return render(props)
}
