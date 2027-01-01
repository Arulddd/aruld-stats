import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/saira'
import '@fontsource/saira-condensed/600.css'
import '@fontsource/saira-condensed/700.css'
import '@fontsource/bebas-neue/latin-400.css'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource/grenze-gotisch/latin-600.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/chakra-petch/latin-500.css'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/chakra-petch/latin-700.css'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import './globals.css'
import './styles.css'
import { settings } from '@/lib/store'
import { asStyle } from '@/lib/styles'
import Titlebar from '@/components/Titlebar'

export const metadata: Metadata = { title: 'Stat Fiend', robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' }
export const dynamic = 'force-dynamic' // the style is read each time the app opens, so it's right from the first moment
export default async function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB" data-style={asStyle((await settings()).style)} suppressHydrationWarning><body><Titlebar />{children}</body></html>
}
