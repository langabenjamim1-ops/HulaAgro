import { Suspense } from 'react'
import { ClassificationPage } from '@/components/production/classification-page'

export default function Page() {
  return <Suspense fallback={<div className="p-8 text-center text-sm text-[#737B72]">A carregar…</div>}><ClassificationPage /></Suspense>
}
