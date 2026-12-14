import { useCallback, useEffect, useState } from 'react'

const KEY = 'gm.panelCollapsed'

/** Collapsed only if this session collapsed it before; a first visit starts open. */
export function readCollapsed(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** "[" toggles the panel, unless the key goes to a field the user is typing in. */
export function isToggleKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): boolean {
  if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey) return false
  const t = e.target as HTMLElement | null
  return !(t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)))
}

const session = () => (typeof window === 'undefined' ? null : window.sessionStorage)

/** The panel's collapsed state, kept for the session, with the "[" shortcut while a panel is shown. */
export function usePanelCollapse(shown: boolean) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(session()))
  const toggle = useCallback(() => setCollapsed((c) => !c), [])
  useEffect(() => {
    try {
      session()?.setItem(KEY, collapsed ? '1' : '0')
    } catch {
      // Storage can be blocked; the state then lasts for the page only.
    }
  }, [collapsed])
  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => {
      if (!isToggleKey(e)) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, shown])
  return { collapsed, toggle }
}
