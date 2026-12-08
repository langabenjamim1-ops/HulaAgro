'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Bug,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  Plus,
  Search,
  ShieldCheck,
  Syringe,
  Thermometer,
  Timer,
  X,
} from 'lucide-react'
import CRUDTable from '@/components/crud/crud-table'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import PageHeader from '@/components/common/page-header'
import { CLIENT_PAGE_SIZE, getClientJson, invalidateClientData, pagedEndpoint } from '@/lib/client-data'
import { POULTRY_DISEASES_DB, type PoultryDiseaseTemplate } from '@/lib/health/poultry-diseases'

interface Disease {
  id: string
  disease_name: string
  disease_code?: string | null
  symptoms?: string | null
  treatment_method?: string | null
  prevention_measures?: string | null
}

interface FormState {
  disease_name: string
  disease_code: string
  symptoms: string
  treatment_method: string
  prevention_measures: string
}

function emptyForm(): FormState {
  return {
    disease_name: '',
    disease_code: '',
    symptoms: '',
    treatment_method: '',
    prevention_measures: '',
  }
}

export default function DiseasesPage() {
  const [records, setRecords] = useState<Disease[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [diseaseMenuOpen, setDiseaseMenuOpen] = useState(false)
  const diseaseDropdownRef = useRef<HTMLDivElement | null>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    void fetchRecords()
  }, [])

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (diseaseDropdownRef.current && !diseaseDropdownRef.current.contains(event.target as Node)) {
        setDiseaseMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  async function fetchRecords(offset = 0, append = false) {
    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setLoadError('')
      const data: unknown = await getClientJson(pagedEndpoint('/api/diseases', offset))
      if (Array.isArray(data)) {
        setRecords((current) => (append ? [...current, ...data] : data))
        setHasMore(data.length === CLIENT_PAGE_SIZE)
      } else {
        setRecords([])
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar o catálogo de doenças.')
      if (!append) setRecords([])
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm(emptyForm())
    setDiseaseMenuOpen(false)
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(id: string) {
    const record = records.find((item) => item.id === id)
    if (!record) return
    setEditingId(id)
    setForm({
      disease_name: record.disease_name || '',
      disease_code: record.disease_code || '',
      symptoms: record.symptoms || '',
      treatment_method: record.treatment_method || '',
      prevention_measures: record.prevention_measures || '',
    })
    setDiseaseMenuOpen(false)
    setFormError('')
    setModalOpen(true)
  }

  function selectDiseasePreset(preset: PoultryDiseaseTemplate) {
    setForm((current) => ({
      ...current,
      disease_name: preset.disease_name,
      disease_code: preset.disease_code,
      symptoms: preset.symptoms,
      treatment_method: preset.treatment_method,
      prevention_measures: preset.prevention_measures,
    }))
    setDiseaseMenuOpen(false)
  }

  const matchingPresets = useMemo(() => {
    const q = form.disease_name.trim().toLowerCase()
    if (!q) return POULTRY_DISEASES_DB
    return POULTRY_DISEASES_DB.filter(
      (item) =>
        item.disease_name.toLowerCase().includes(q) ||
        item.disease_code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    )
  }, [form.disease_name])

  const hasExactPresetMatch = useMemo(() => {
    const q = form.disease_name.trim().toLowerCase()
    if (!q) return false
    return POULTRY_DISEASES_DB.some((item) => item.disease_name.toLowerCase() === q)
  }, [form.disease_name])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (!form.disease_name.trim()) {
      setFormError('Indique o nome da doença.')
      return
    }

    try {
      setSaving(true)
      const url = editingId ? `/api/diseases/${editingId}` : '/api/diseases'
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disease_name: form.disease_name.trim(),
          disease_code: form.disease_code.trim() || null,
          symptoms: form.symptoms.trim() || null,
          treatment_method: form.treatment_method.trim() || null,
          prevention_measures: form.prevention_measures.trim() || null,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível guardar a doença.')
      }

      invalidateClientData('/api/diseases')
      setModalOpen(false)
      await fetchRecords()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao guardar doença.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      setIsDeleting(true)
      const response = await fetch(`/api/diseases/${deleteId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao eliminar doença')
      invalidateClientData('/api/diseases')
      await fetchRecords()
      setDeleteId(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao eliminar doença.')
    } finally {
      setIsDeleting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter((record) =>
      [
        record.disease_name,
        record.disease_code,
        record.symptoms,
        record.treatment_method,
        record.prevention_measures,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [records, search])

  const stats = useMemo(() => {
    let withTreatment = 0
    let withPrevention = 0
    for (const r of records) {
      if (r.treatment_method?.trim()) withTreatment += 1
      if (r.prevention_measures?.trim()) withPrevention += 1
    }
    return {
      total: records.length,
      withTreatment,
      withPrevention,
    }
  }, [records])

  const columns = [
    {
      key: 'disease_name',
      label: 'Doença',
      render: (value: string, row: Disease) => (
        <div>
          <p className="font-semibold text-[#3A4256]">{value}</p>
          {row.disease_code && <p className="text-xs text-[#6B7488]">Cód.: {row.disease_code}</p>}
        </div>
      ),
    },
    {
      key: 'symptoms',
      label: 'Sintomas principais',
      render: (value: string | null) => (
        <span className="line-clamp-2 max-w-xs text-[#3A4256]">{value || '—'}</span>
      ),
    },
    {
      key: 'treatment_method',
      label: 'Protocolo de tratamento',
      render: (value: string | null) => (
        <span className="line-clamp-2 max-w-xs text-[#3A4256]">{value || '—'}</span>
      ),
    },
    {
      key: 'prevention_measures',
      label: 'Medidas preventivas',
      render: (value: string | null) => (
        <span className="line-clamp-2 max-w-xs text-[#3A4256]">{value || '—'}</span>
      ),
    },
  ]

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/modules/health"
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar para Sanidade
          </Link>
          <PageHeader
            title="Doenças"
            description="Consulte o catálogo sanitário de doenças, sintomas de alerta, protocolos de tratamento e medidas preventivas."
          />
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Nova doença
        </button>
      </div>

      {/* Navegação rápida para as restantes áreas do módulo de Sanidade */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E9F5] bg-white px-4 py-3 text-xs">
        <span className="font-semibold text-[#6B7488]">Outras áreas de Sanidade:</span>
        <Link
          href="/modules/health/records"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Activity className="h-3.5 w-3.5 text-[#2FB394]" />
          Registos de saúde
        </Link>
        <Link
          href="/modules/health/vaccination"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Syringe className="h-3.5 w-3.5 text-[#2FB394]" />
          Vacinação
        </Link>
        <Link
          href="/modules/health/medicines"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Thermometer className="h-3.5 w-3.5 text-[#2FB394]" />
          Medicamentos
        </Link>
        <Link
          href="/modules/health/quarantine"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7FE] px-2.5 py-1.5 font-medium text-[#3A4256] transition-colors hover:bg-[#E3E9F5]"
        >
          <Timer className="h-3.5 w-3.5 text-[#2FB394]" />
          Quarentena
        </Link>
      </div>

      {/* Resumo do catálogo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Doenças catalogadas</span>
            <Bug className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.total}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Com protocolo terapêutico</span>
            <ClipboardCheck className="h-4 w-4 text-[#2FB394]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#3A4256]">{stats.withTreatment}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B7488]">
            <span>Com medidas preventivas</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{stats.withPrevention}</p>
        </div>
      </div>

      {/* Pesquisa */}
      <div className="rounded-[20px] bg-white p-4 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7488]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome, código, sintomas, tratamento ou prevenção..."
            className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-9 pr-3 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <CRUDTable
        columns={columns}
        data={filteredRecords}
        onEdit={openEditModal}
        onDelete={(id) => setDeleteId(id)}
        loading={loading}
      />

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void fetchRecords(records.length, true)}
            disabled={loadingMore}
            className="rounded-xl border border-[#E3E9F5] bg-white px-5 py-2 text-sm font-semibold text-[#5F5E73] transition-colors hover:bg-[#F4F7FE] disabled:opacity-60"
          >
            {loadingMore ? 'A carregar…' : 'Carregar mais doenças'}
          </button>
        </div>
      )}

      {/* Modal Criar / Editar Doença */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1FB] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#3A4256]">
                  {editingId ? 'Editar doença no catálogo' : 'Adicionar doença ao catálogo'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7488]">
                  Documente sintomas, protocolo de tratamento e medidas preventivas para referência da equipa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#6B7488] hover:bg-[#F4F7FE]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div ref={diseaseDropdownRef} className="relative sm:col-span-2">
                  <label className="block text-sm font-medium text-[#3A4256]">
                    Nome da doença
                    <div className="relative mt-1">
                      <input
                        type="text"
                        required
                        value={form.disease_name}
                        onFocus={() => setDiseaseMenuOpen(true)}
                        onChange={(e) => {
                          setForm((f) => ({ ...f, disease_name: e.target.value }))
                          setDiseaseMenuOpen(true)
                        }}
                        placeholder="Escolha da lista ou escreva o nome..."
                        className="w-full rounded-xl border border-[#E3E9F5] bg-white py-2 pl-3 pr-9 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                      <button
                        type="button"
                        onClick={() => setDiseaseMenuOpen((open) => !open)}
                        aria-label="Mostrar lista de doenças"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7488] hover:bg-[#F4F7FE]"
                      >
                        <ChevronDown className={`h-4 w-4 transition-transform ${diseaseMenuOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </label>

                  {diseaseMenuOpen && (
                    <div className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-[#E3E9F5] bg-white shadow-lg">
                      <div className="border-b border-[#EDF1FB] bg-[#F8FAFF] px-3 py-1.5 text-[11px] font-semibold text-[#6B7488]">
                        Base de doenças avícolas ({matchingPresets.length}) — clique para preencher ou escreva um nome próprio
                      </div>
                      <ul className="max-h-56 overflow-y-auto divide-y divide-[#F4F7FE]">
                        {form.disease_name.trim() && !hasExactPresetMatch && (
                          <li>
                            <button
                              type="button"
                              onClick={() => setDiseaseMenuOpen(false)}
                              className="flex w-full items-center justify-between bg-[#F0FDF9] px-3 py-2 text-left text-xs font-semibold text-[#1E826A] hover:bg-[#E3F5F0]"
                            >
                              <span>Usar nome personalizado: &ldquo;{form.disease_name.trim()}&rdquo;</span>
                              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#2FB394]">Novo</span>
                            </button>
                          </li>
                        )}
                        {matchingPresets.map((preset) => (
                          <li key={preset.disease_code}>
                            <button
                              type="button"
                              onClick={() => selectDiseasePreset(preset)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[#F4F7FE]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#3A4256]">{preset.disease_name}</p>
                                <p className="truncate text-[11px] text-[#6B7488]">{preset.symptoms}</p>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#EDF1FB] px-2 py-0.5 text-[10px] font-semibold text-[#5F5E73]">
                                {preset.category}
                              </span>
                            </button>
                          </li>
                        ))}
                        {matchingPresets.length === 0 && (
                          <li className="px-3 py-3 text-xs text-[#6B7488]">
                            Nenhuma doença correspondente na base padrão. Continue a escrever para registar com nome personalizado.
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>

                <label className="block text-sm font-medium text-[#3A4256]">
                  Código (opcional)
                  <input
                    type="text"
                    value={form.disease_code}
                    onChange={(e) => setForm((f) => ({ ...f, disease_code: e.target.value }))}
                    placeholder="Ex: COC-01"
                    className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#3A4256]">
                Sintomas principais
                <textarea
                  rows={3}
                  value={form.symptoms}
                  onChange={(e) => setForm((f) => ({ ...f, symptoms: e.target.value }))}
                  placeholder="Sinais clínicos observáveis nas aves (ex: diarreia sanguinolenta, prostração, penas arrepiadas...)"
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#3A4256]">
                Protocolo de tratamento
                <textarea
                  rows={3}
                  value={form.treatment_method}
                  onChange={(e) => setForm((f) => ({ ...f, treatment_method: e.target.value }))}
                  placeholder="Conduta terapêutica recomendada, medicação de referência e duração..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <label className="block text-sm font-medium text-[#3A4256]">
                Medidas preventivas e biossegurança
                <textarea
                  rows={3}
                  value={form.prevention_measures}
                  onChange={(e) => setForm((f) => ({ ...f, prevention_measures: e.target.value }))}
                  placeholder="Vacinação, desinfeção do galpão, controlo de humidade da cama, isolamento..."
                  className="mt-1 w-full rounded-xl border border-[#E3E9F5] bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E3E9F5] px-4 py-2.5 text-sm font-semibold text-[#6B7488] hover:bg-[#F4F7FE]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Adicionar doença'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteId !== null}
        title="Eliminar doença do catálogo"
        message="Tem certeza que deseja eliminar esta doença do catálogo? Esta ação não pode ser desfeita."
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}
