import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/saira'
import '@fontsource/saira-condensed/600.css'
import '@fontsource/saira-condensed/700.css'
import '@fontsource/bebas-neue/latin-400.css'
import './globals.css'
import Titlebar from '@/components/Titlebar'

export const metadata: Metadata = { title: 'Stat Fiend', robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB"><body><Titlebar />{children}</body></html>
}
