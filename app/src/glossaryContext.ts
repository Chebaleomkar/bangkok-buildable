import { createContext, useContext } from 'react'

export const GlossaryContext = createContext<(term: string | null) => void>(() => {})

/** Opens the glossary at the entry whose bold name contains `term` (case-insensitive), or at the top. */
export const useGlossary = () => useContext(GlossaryContext)
