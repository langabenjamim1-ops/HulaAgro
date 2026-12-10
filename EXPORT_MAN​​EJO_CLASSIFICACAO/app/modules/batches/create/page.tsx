'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import FormSection, { FormInput, FormSelect, FormTextarea } from '@/components/crud/form-section'
import PageHeader from '@/components/common/page-header'
import GeneticsSelect from '@/components/batches/genetics-select'
import FacilitySelect from '@/components/batches/facility-select'
import { invalidateClientData } from '@/lib/client-data'
import { formatMZN, formatNumber } from '@/lib/batches/labels'

export default function CreateBatchPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formData, setFormData] = useState({
    batch_code: '',
    bird_type: '',
    birds_count: '',
    genetics: '',
    facility_location: '',
    facility_id: '',
    start_date: new Date().toISOString().split('T')[0],
    origin_supplier: '',
    hatch_date: '',
    document_number: '',
    ordered_count: '',
    unit_cost: '',
    record_cost: true,
    notes: ''
  })

  const received = parseInt(formData.birds_count) || 0
  const ordered = parseInt(formData.ordered_count) || 0
  const unitCost = parseFloat(formData.unit_cost) || 0
  const difference = ordered && received ? received - ordered : null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (!formData.batch_code.trim() || !formData.bird_type || !formData.birds_count || !formData.start_date) {
      setError('Preencha todos os campos obrigatórios')
      return
    }
    if (received <= 0) {
      setError('A quantidade de aves tem de ser maior que 0')
      return
    }
    if (formData.hatch_date && formData.hatch_date > formData.start_date) {
      setError('A data de nascimento não pode ser depois da data de entrada')
      return
    }

    try {
      setLoading(true)
      setError('')

      const response = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          birds_count: received,
          ordered_count: formData.ordered_count ? ordered : null,
          unit_cost: formData.unit_cost ? unitCost : null,
        })
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Failed to create batch')

      invalidateClientData('/api/batches')
      invalidateClientData('/api/purchases')
      invalidateClientData('/api/costs')
      router.push(data.id ? `/modules/batches/${data.id}` : '/modules/batches/list')
    } catch (err) {
      console.error('[v0] Error creating batch:', err)
      setError(err instanceof Error ? err.message : 'Erro ao criar lote. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6 font-sans">
      <div className="flex items-center gap-2">
        <Link href="/modules/batches/list">
          <ArrowLeft className="w-5 h-5 text-[#292F29] cursor-pointer hover:text-[#737B72]" />
        </Link>
        <PageHeader
          title="Criar Novo Lote"
          description="Registe um novo lote de aves no seu galpão"
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <FormSection title="Informações do Lote" columns={2}>
          <FormInput
            label="Código do Lote"
            required
            placeholder="Ex: LOTE-001"
            value={formData.batch_code}
            onChange={(e) => setFormData({ ...formData, batch_code: e.target.value })}
          />

          <FormSelect
            label="Tipo de Ave"
            required
            value={formData.bird_type}
            onChange={(e) => setFormData({ ...formData, bird_type: e.target.value })}
            options={[
              { value: 'layers', label: 'Postura (ovos)' },
              { value: 'broilers', label: 'Corte (carne)' },
              { value: 'breeders', label: 'Reprodução' }
            ]}
          />

          <FormInput
            label="Quantidade de Aves Recebidas"
            required
            type="number"
            min={1}
            placeholder="5000"
            value={formData.birds_count}
            onChange={(e) => setFormData({ ...formData, birds_count: e.target.value })}
          />

          <GeneticsSelect
            birdType={formData.bird_type}
            value={formData.genetics}
            onChange={(genetics) => setFormData((current) => ({ ...current, genetics }))}
          />

          <FacilitySelect
            facilityId={formData.facility_id}
            location={formData.facility_location}
            onChange={(value) => setFormData((current) => ({ ...current, ...value }))}
          />

          <FormInput
            label="Data de Entrada"
            required
            type="date"
            value={formData.start_date}
            onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
          />
        </FormSection>

        <FormSection title="Origem e Compra" columns={2}>
          <FormInput
            label="Fornecedor / Incubadora"
            placeholder="Ex: Incubadora Central"
            value={formData.origin_supplier}
            onChange={(e) => setFormData({ ...formData, origin_supplier: e.target.value })}
          />

          <FormInput
            label="Data de Nascimento das Aves"
            type="date"
            value={formData.hatch_date}
            onChange={(e) => setFormData({ ...formData, hatch_date: e.target.value })}
          />

          <FormInput
            label="Nº da Guia / Fatura"
            placeholder="Ex: FT 2026/0123"
            value={formData.document_number}
            onChange={(e) => setFormData({ ...formData, document_number: e.target.value })}
          />

          <FormInput
            label="Quantidade Encomendada"
            type="number"
            min={1}
            placeholder="5000"
            value={formData.ordered_count}
            onChange={(e) => setFormData({ ...formData, ordered_count: e.target.value })}
          />

          <FormInput
            label="Custo por Ave (MZN)"
            type="number"
            min={0}
            step="0.01"
            placeholder="45.00"
            value={formData.unit_cost}
            onChange={(e) => setFormData({ ...formData, unit_cost: e.target.value })}
          />

          <div className="flex flex-col justify-end gap-1 text-xs sm:text-sm text-[#292F29]">
            {unitCost > 0 && received > 0 && (
              <p>Custo total das aves: <strong>{formatMZN(unitCost * received)}</strong></p>
            )}
            {difference !== null && difference !== 0 && (
              <p className={difference < 0 ? 'text-[#C65353]' : 'text-[#34472D]'}>
                {difference < 0
                  ? `Faltam ${formatNumber(Math.abs(difference))} aves em relação ao encomendado`
                  : `Recebidas ${formatNumber(difference)} aves a mais do que o encomendado`}
              </p>
            )}
          </div>

          {(formData.origin_supplier || formData.document_number || unitCost > 0) && (
            <div className="sm:col-span-2 space-y-2 rounded-lg border border-[#34472D]/20 bg-[#EDF2E8]/60 p-3.5 text-xs text-[#292F29]">
              <p>
                <strong>Integração automática:</strong> ao criar este lote, a aquisição será registada automaticamente em <strong>Compras</strong>
                {formData.document_number ? ` (Guia ${formData.document_number})` : ''}.
              </p>
              {unitCost > 0 && received > 0 && (
                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#34472D]">
                  <input
                    type="checkbox"
                    checked={formData.record_cost}
                    onChange={(e) => setFormData({ ...formData, record_cost: e.target.checked })}
                    className="h-4 w-4 rounded border-[#E5E8E2]"
                  />
                  <span>Lançar também {formatMZN(unitCost * received)} em Custos (Aquisição de Pintos / Aves)</span>
                </label>
              )}
            </div>
          )}
        </FormSection>

        <FormSection title="Observações">
          <FormTextarea
            label="Notas Adicionais"
            placeholder="Informações extras sobre o lote"
            rows={4}
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          />
        </FormSection>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {loading ? 'Criando...' : 'Criar Lote'}
          </button>
          <Link
            href="/modules/batches/list"
            className="flex-1 rounded-lg border border-[#E5E8E2] bg-white px-4 py-2.5 text-center text-sm font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]"
          >
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}