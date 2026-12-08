import React from "react"
import type { Metadata, Viewport } from 'next'
import { Inter, Manrope, JetBrains_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { AviculturaChatbot } from '@/components/ai/avicultura-chatbot'
import { InstallButton } from '@/components/pwa/install-button'
import { OfflineIndicator } from '@/components/pwa/offline-indicator'
import './globals.css'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'HULA AGRO - Gestão Avícola Inteligente',
  description: 'Sistema completo de gestão avícola com IA. Instale como app no seu celular.',
  generator: 'v0.app',
  applicationName: 'HULA AGRO',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'HULA AGRO',
  },
  formatDetection: {
    telephone: false,
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/icons/icon-192.png', sizes: '192x192' },
    ],
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
}

export const viewport: Viewport = {
  themeColor: '#34472D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="bg-background">
      <body className={`${inter.variable} ${manrope.variable} ${jetbrainsMono.variable} font-sans antialiased overflow-hidden`}>
        <OfflineIndicator />
        {children}
        <InstallButton />
        <AviculturaChatbot />
        <Analytics />
      </body>
    </html>
  )
}