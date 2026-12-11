'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import PageHeader from '@/components/common/page-header'
import { BatchProductionPanel } from '@/components/batches/batch-production-panel'
import { BatchIndicators } from '@/components/batches/batch-indicators'

export default function BatchRecordsPage() {
  const params = useParams()
  const batchId = String(params.id)

  return (
    <div className="space-y-4 sm:space-y-6 font-sans">
      <div className="flex items-center gap-2">
        <Link href={`/modules/batches/${batchId}`} aria-label="Voltar ao lote">
          <ArrowLeft className="h-5 w-5 cursor-pointer text-[#292F29] hover:text-[#737B72]" />
        </Link>
        <PageHeader title="Registos do lote" description="Histórico de postura, consumo e pesagens (consulta)" />
      </div>
      <BatchIndicators batchId={batchId} />
      <BatchProductionPanel batchId={batchId} />
    </div>
  )
}