'use client'
import { createContext, useContext } from 'react'
/** Opens a player's profile. Names are plain text wherever this isn't provided. */
export const OpenPlayer = createContext<((key: string) => void) | null>(null)
export default function PlayerLink({ id, children }: { id: string; children: React.ReactNode }) {
  const open = useContext(OpenPlayer)
  return open && id ? <button className="name" onClick={() => open(id)}>{children}</button> : <>{children}</>
}
