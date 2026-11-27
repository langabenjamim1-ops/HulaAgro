import { Suspense } from 'react'
import { ClassificationPage } from '@/components/production/classification-page'

export default function Page() {
  return <Suspense fallback={<div className="p-8 text-center text-sm text-[#6B7488]">A carregar…</div>}><ClassificationPage /></Suspense>
}
