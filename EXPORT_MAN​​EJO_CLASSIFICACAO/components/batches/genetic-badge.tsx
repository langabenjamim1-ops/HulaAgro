'use client'

import { useState, type ReactNode } from 'react'
import { EGG_TYPE_META, normalizeEggType, type EggType } from '@/lib/batches/genetics'

interface GeneticVisualProps {
  name: string
  birdType?: string | null
  category?: string | null
  birdImageUrl?: string | null
  eggImageUrl?: string | null
  eggType?: string | null
  compact?: boolean
}

function BirdFallbackSvg({ birdType, eggType }: { birdType?: string | null; eggType: EggType }) {
  const isBroiler = birdType === 'broilers'
  const feather = isBroiler ? '#F3F4F0' : eggType === 'brown' ? '#B96F41' : eggType === 'white' ? '#F8F9F6' : '#C9A374'
  const stroke = isBroiler ? '#8A9386' : eggType === 'brown' ? '#7D4725' : '#737B72'
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true">
      <rect width="48" height="48" rx="8" fill="#EDF2E8" />
      <path d="M12 29c0-7 5-12 12-12 4 0 7 2 9 5l4-1-2 4c1 5-3 10-9 11h-6c-5 0-8-3-8-7Z" fill={feather} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M31 15c0-2 2-4 4-3 1 .5 1 2 0 3" fill="#C65353" />
      <circle cx="30" cy="20" r="1.4" fill="#292F29" />
      <path d="M21 36v5M26 36v5" stroke="#A88952" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function HoverZoom({
  caption,
  preview,
  children,
}: {
  caption: string
  preview: ReactNode
  children: ReactNode
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  function handleEnter(event: React.MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const cardW = 196
    const cardH = 220
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardW - 12)
    const showAbove = rect.bottom + cardH + 12 > window.innerHeight && rect.top > cardH + 12
    const top = showAbove ? rect.top - cardH - 8 : rect.bottom + 8
    setPos({ top, left })
  }

  return (
    <div
      className="relative inline-flex cursor-zoom-in"
      onMouseEnter={handleEnter}
      onMouseLeave={() => setPos(null)}
    >
      {children}
      {pos && (
        <div
          style={{ top: pos.top, left: pos.left }}
          className="pointer-events-none fixed z-50 w-[196px] rounded-xl border border-[#E5E8E2] bg-white p-2 shadow-lg"
        >
          <div className="h-44 w-full overflow-hidden rounded-lg border border-[#E5E8E2] bg-[#F8F9F6]">
            {preview}
          </div>
          <p className="mt-1.5 truncate px-0.5 text-center text-xs font-medium text-[#292F29]">{caption}</p>
        </div>
      )}
    </div>
  )
}

export function EggTypeBadge({
  name,
  birdType,
  category,
  eggType,
  eggImageUrl,
}: {
  name: string
  birdType?: string | null
  category?: string | null
  eggType?: string | null
  eggImageUrl?: string | null
}) {
  const resolved = normalizeEggType(eggType, name, category, birdType)
  const meta = EGG_TYPE_META[resolved]
  const badge = (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${meta.badgeClass}`}>
      {eggImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={eggImageUrl} alt={`Ovo ${meta.label}`} className="h-4 w-4 rounded-full border border-black/10 object-cover" />
      ) : (
        <svg viewBox="0 0 16 18" className="h-3.5 w-3 shrink-0" aria-hidden="true">
          <path
            d="M8 1.2C5.2 1.2 2.4 6.1 2.4 10.6c0 3.4 2.4 6.2 5.6 6.2s5.6-2.8 5.6-6.2C13.6 6.1 10.8 1.2 8 1.2Z"
            fill={meta.shellHex}
            stroke={meta.borderHex}
            strokeWidth="1.3"
          />
        </svg>
      )}
      <span>{meta.label}</span>
    </span>
  )

  if (!eggImageUrl) return badge
  return (
    <HoverZoom
      caption={`${name || 'Ovo'} · ${meta.label}`}
      preview={
        // eslint-disable-next-line @next/next/no-img-element
        <img src={eggImageUrl} alt={`Ovo ${meta.label}`} className="h-full w-full object-cover" />
      }
    >
      {badge}
    </HoverZoom>
  )
}

export function GeneticPreview({
  name,
  birdType,
  category,
  birdImageUrl,
  eggImageUrl,
  eggType,
  compact = false,
}: GeneticVisualProps) {
  const resolvedEgg = normalizeEggType(eggType, name, category, birdType)
  const size = compact ? 'h-10 w-10' : 'h-12 w-12'

  const birdNode = birdImageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={birdImageUrl} alt={`Ave da genética ${name}`} className="h-full w-full object-cover" />
  ) : (
    <BirdFallbackSvg birdType={birdType} eggType={resolvedEgg} />
  )

  return (
    <div className="flex items-center gap-3">
      <div className="flex shrink-0 items-center gap-1.5">
        <HoverZoom caption={name ? `Ave · ${name}` : 'Ave'} preview={birdNode}>
          <div className={`${size} overflow-hidden rounded-lg border border-[#E5E8E2] bg-[#EDF2E8] transition-transform hover:scale-105`}>
            {birdNode}
          </div>
        </HoverZoom>
        {eggImageUrl && (
          <HoverZoom
            caption={name ? `Ovo · ${name}` : 'Ovo'}
            preview={
              // eslint-disable-next-line @next/next/no-img-element
              <img src={eggImageUrl} alt={`Ovo da genética ${name}`} className="h-full w-full object-cover" />
            }
          >
            <div className={`${size} overflow-hidden rounded-lg border border-[#E5E8E2] bg-[#F8F9F6] transition-transform hover:scale-105`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={eggImageUrl} alt={`Ovo da genética ${name}`} className="h-full w-full object-cover" />
            </div>
          </HoverZoom>
        )}
      </div>
      {name && (
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-semibold text-[#292F29]">{name}</p>
          <EggTypeBadge name={name} birdType={birdType} category={category} eggType={resolvedEgg} eggImageUrl={eggImageUrl} />
        </div>
      )}
    </div>
  )
}
