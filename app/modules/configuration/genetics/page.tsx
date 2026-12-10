'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Download, ImagePlus, Pencil, Trash2 } from 'lucide-react'
import PageHeader from '@/components/common/page-header'
import ConfirmDialog from '@/components/crud/confirm-dialog'
import FormSection, { FormInput, FormSelect, FormTextarea } from '@/components/crud/form-section'
import { EggTypeBadge, GeneticPreview } from '@/components/batches/genetic-badge'
import { EGG_TYPE_META, inferEggType, type EggType } from '@/lib/batches/genetics'
import { invalidateClientData } from '@/lib/client-data'
import { birdTypeLabel } from '@/lib/batches/labels'

interface Genetic {
  id: string
  genetic_code: string
  genetic_name: string
  bird_type: string | null
  category: string | null
  origin: string | null
  classification: string | null
  purpose: string | null
  plumage: string | null
  comb: string | null
  legs: string | null
  beak: string | null
  body: string | null
  stature: string | null
  adaptation: string | null
  characteristics: string | null
  bird_image_url: string | null
  egg_image_url: string | null
  egg_type: EggType | null
  is_active: boolean
  batches_count: number
}

const emptyForm = {
  genetic_name: '',
  bird_type: '',
  category: '',
  origin: '',
  classification: '',
  purpose: '',
  plumage: '',
  comb: '',
  legs: '',
  beak: '',
  body: '',
  stature: '',
  adaptation: '',
  characteristics: '',
  bird_image_url: '',
  egg_image_url: '',
  egg_type: '' as string,
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  const src = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Imagem inválida.'))
      el.src = src
    })
    const maxDim = 320
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a imagem.')
    ctx.drawImage(img, 0, 0, width, height)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(src)
  }
}

export default function GeneticsConfigPage() {
  const [items, setItems] = useState<Genetic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Genetic | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/genetics?all=1', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar as genéticas.')
      setItems(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) {
      console.error('[v0] Error loading genetics:', err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as genéticas.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const categories = Array.from(new Set(items.map((item) => item.category).filter(Boolean))) as string[]

  function startEdit(item: Genetic) {
    setEditingId(item.id)
    setForm({
      genetic_name: item.genetic_name,
      bird_type: item.bird_type || '',
      category: item.category || '',
      origin: item.origin || '',
      classification: item.classification || '',
      purpose: item.purpose || '',
      plumage: item.plumage || '',
      comb: item.comb || '',
      legs: item.legs || '',
      beak: item.beak || '',
      body: item.body || '',
      stature: item.stature || '',
      adaptation: item.adaptation || '',
      characteristics: item.characteristics || '',
      bird_image_url: item.bird_image_url || '',
      egg_image_url: item.egg_image_url || '',
      egg_type: item.egg_type || inferEggType(item.genetic_name, item.category, item.bird_type),
    })
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleImageUpload(field: 'bird_image_url' | 'egg_image_url', file: File | null) {
    if (!file) return
    try {
      const dataUrl = await resizeImageToDataUrl(file)
      setForm((prev) => ({ ...prev, [field]: dataUrl }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a imagem.')
    }
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form.genetic_name.trim()) {
      setError('Indique o nome da genética')
      return
    }
    try {
      setSaving(true)
      setError('')
      const response = await fetch(editingId ? `/api/genetics/${editingId}` : '/api/genetics', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível guardar a genética.')
      if (data.media_columns_missing || data.details_columns_missing) {
        const missing = [
          data.media_columns_missing ? '18_genetics_media.sql' : null,
          data.details_columns_missing ? '19_genetics_details.sql' : null,
        ].filter(Boolean).join(' e ')
        setError(`Os dados básicos foram guardados, mas alguns campos não foram gravados porque falta executar a migração ${missing} no SQL Editor do Supabase.`)
      }
      setNotice(editingId
        ? `Genética atualizada.${data.renamed_batches ? ` ${data.renamed_batches} lote(s) passaram a usar o novo nome.` : ''}`
        : 'Genética registada.')
      invalidateClientData('/api/genetics')
      cancelEdit()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a genética.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(item: Genetic) {
    try {
      const response = await fetch(`/api/genetics/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !item.is_active }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível alterar o estado.')
      invalidateClientData('/api/genetics')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o estado.')
    }
  }

  async function importCatalog() {
    try {
      setImporting(true)
      setError('')
      const response = await fetch('/api/genetics/seed', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível importar o catálogo.')
      setNotice(data.inserted
        ? `${data.inserted} genéticas importadas.${data.skipped ? ` ${data.skipped} já existiam.` : ''}`
        : 'O catálogo padrão já estava todo importado.')
      invalidateClientData('/api/genetics')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível importar o catálogo.')
    } finally {
      setImporting(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      setDeleting(true)
      const response = await fetch(`/api/genetics/${deleteTarget.id}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível apagar a genética.')
      invalidateClientData('/api/genetics')
      setNotice('Genética apagada.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível apagar a genética.')
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6 font-sans">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader title="Genéticas e linhagens" description="Catálogo de linhagens disponíveis ao registar lotes." />
        <button
          type="button"
          onClick={importCatalog}
          disabled={importing}
          className="inline-flex items-center justify-center gap-2 rounded border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {importing ? 'A importar…' : 'Importar catálogo padrão'}
        </button>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-semibold underline">Fechar</button>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="font-semibold underline">Fechar</button>
        </div>
      )}

      <form onSubmit={save} className="space-y-4">
        <FormSection title={editingId ? 'Editar genética' : 'Registar genética'} columns={2}>
          <FormInput label="Nome da genética" required placeholder="Ex: Lohmann Brown" value={form.genetic_name} onChange={(e) => setForm({ ...form, genetic_name: e.target.value })} />
          <FormSelect
            label="Tipo de ave"
            value={form.bird_type}
            onChange={(e) => setForm({ ...form, bird_type: e.target.value })}
            options={[
              { value: 'layers', label: 'Postura (ovos)' },
              { value: 'broilers', label: 'Corte (carne)' },
              { value: 'breeders', label: 'Reprodução' },
            ]}
          />
          <div className="flex flex-col gap-1">
            <FormInput label="Categoria / grupo" list="genetic-categories" placeholder="Ex: Postura · ovos castanhos" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <datalist id="genetic-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
          </div>
          <FormSelect
            label="Tipo de ovo"
            value={form.egg_type}
            onChange={(e) => setForm({ ...form, egg_type: e.target.value })}
            options={[
              { value: 'brown', label: EGG_TYPE_META.brown.label },
              { value: 'white', label: EGG_TYPE_META.white.label },
              { value: 'cream', label: EGG_TYPE_META.cream.label },
              { value: 'tinted', label: EGG_TYPE_META.tinted.label },
              { value: 'none', label: EGG_TYPE_META.none.label },
            ]}
          />
          <FormInput label="Origem" placeholder="Ex: Desenvolvida pela Hubbard, empresa especializada em genética avícola." value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} />
          <FormInput label="Classificação" placeholder="Ex: Linhagem genética de fêmeas reprodutoras da gama Hubbard Premium." value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} />
          <FormInput label="Finalidade" placeholder="Ex: Produção de pintos destinados à criação de frangos de carne de crescimento intermédio." value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          <FormInput label="Adaptação" placeholder="Ex: Indicada para sistemas de criação extensivos, ao ar livre e orgânicos." value={form.adaptation} onChange={(e) => setForm({ ...form, adaptation: e.target.value })} />
          <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3 items-start rounded-lg border border-[#E5E8E2] bg-[#F8F9F6] p-3.5">
            <div className="space-y-2">
              <FormInput
                label="Foto da ave (URL ou ficheiro)"
                placeholder="https://... ou carregue abaixo"
                value={form.bird_image_url.startsWith('data:') ? '' : form.bird_image_url}
                onChange={(e) => setForm({ ...form, bird_image_url: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E8E2] bg-white px-3 py-1.5 text-xs font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]">
                  <ImagePlus className="h-3.5 w-3.5 text-[#637C45]" />
                  <span>Carregar foto da ave</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleImageUpload('bird_image_url', e.target.files?.[0] ?? null)} />
                </label>
                {form.bird_image_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, bird_image_url: '' })}
                    className="text-xs font-medium text-[#C65353] hover:underline"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <FormInput
                label="Foto do ovo (URL ou ficheiro)"
                placeholder="https://... ou carregue abaixo"
                value={form.egg_image_url.startsWith('data:') ? '' : form.egg_image_url}
                onChange={(e) => setForm({ ...form, egg_image_url: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E8E2] bg-white px-3 py-1.5 text-xs font-medium text-[#292F29] transition-colors hover:bg-[#EDF2E8]">
                  <ImagePlus className="h-3.5 w-3.5 text-[#637C45]" />
                  <span>Carregar foto do ovo</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleImageUpload('egg_image_url', e.target.files?.[0] ?? null)} />
                </label>
                {form.egg_image_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, egg_image_url: '' })}
                    className="text-xs font-medium text-[#C65353] hover:underline"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E8E2] bg-white p-3">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#737B72]">Pré-visualização</p>
              <GeneticPreview
                name={form.genetic_name.trim() || 'Nova genética'}
                birdType={form.bird_type || null}
                category={form.category || null}
                birdImageUrl={form.bird_image_url || null}
                eggImageUrl={form.egg_image_url || null}
                eggType={form.egg_type || null}
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <FormTextarea label="Características genéticas" rows={2} placeholder="Ex: Apresenta maior potencial de crescimento e rendimento de peito em comparação com a linhagem JA57." value={form.characteristics} onChange={(e) => setForm({ ...form, characteristics: e.target.value })} />
          </div>
        </FormSection>
        <FormSection title="Morfologia da linhagem" columns={3}>
          <FormInput label="Plumagem" placeholder="Ex: Castanho-dourada, com tonalidades avermelhadas." value={form.plumage} onChange={(e) => setForm({ ...form, plumage: e.target.value })} />
          <FormInput label="Crista" placeholder="Ex: Vermelha, geralmente simples." value={form.comb} onChange={(e) => setForm({ ...form, comb: e.target.value })} />
          <FormInput label="Pernas" placeholder="Ex: Amareladas, de comprimento médio." value={form.legs} onChange={(e) => setForm({ ...form, legs: e.target.value })} />
          <FormInput label="Bico" placeholder="Ex: Amarelado, ligeiramente curvo." value={form.beak} onChange={(e) => setForm({ ...form, beak: e.target.value })} />
          <FormInput label="Corpo" placeholder="Ex: Bem desenvolvido, com boa conformação corporal." value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <FormInput label="Porte" placeholder="Ex: Médio a grande, com estrutura corporal robusta." value={form.stature} onChange={(e) => setForm({ ...form, stature: e.target.value })} />
        </FormSection>
        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
            {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Registar genética'}
          </button>
          {editingId && (
            <button type="button" onClick={cancelEdit} className="rounded border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#292F29] hover:bg-[#EDF2E8]">Cancelar</button>
          )}
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E5E8E2] bg-white">
        <div className="border-b border-[#E5E8E2] px-4 py-3 sm:px-6"><h3 className="font-heading text-sm font-semibold text-[#292F29] sm:text-base">Genéticas registadas ({items.length})</h3></div>
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-[#737B72]">A carregar…</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[#737B72]">Ainda não há genéticas. Registe uma acima ou use «Importar catálogo padrão».</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[#737B72]">
                <tr><th className="px-4 py-2.5">Ave e Genética</th><th className="px-4 py-2.5">Tipo de ave</th><th className="px-4 py-2.5">Tipo de ovo</th><th className="px-4 py-2.5">Origem</th><th className="px-4 py-2.5 text-right">Lotes</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-center">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E5E8E2]">
                {items.map((item) => {
                  const isExpanded = expandedId === item.id
                  const specs = [
                    ['Origem', item.origin],
                    ['Classificação', item.classification],
                    ['Finalidade', item.purpose],
                    ['Plumagem', item.plumage],
                    ['Crista', item.comb],
                    ['Pernas', item.legs],
                    ['Bico', item.beak],
                    ['Corpo', item.body],
                    ['Porte', item.stature],
                    ['Adaptação', item.adaptation],
                    ['Características genéticas', item.characteristics],
                  ].filter(([, val]) => Boolean(val)) as [string, string][]
                  return (
                    <Fragment key={item.id}>
                      <tr className={`text-[#292F29] transition-colors hover:bg-[#F8F9F6] ${item.is_active ? '' : 'opacity-60'}`}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <GeneticPreview
                              name=""
                              birdType={item.bird_type}
                              category={item.category}
                              birdImageUrl={item.bird_image_url}
                              eggType={item.egg_type}
                              compact
                            />
                            <div>
                              <p className="font-semibold text-[#292F29]">{item.genetic_name}</p>
                              <span className="block text-xs text-[#737B72]">{item.category || item.genetic_code}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">{item.bird_type ? birdTypeLabel(item.bird_type) : '—'}</td>
                        <td className="px-4 py-2.5">
                          <EggTypeBadge
                            name={item.genetic_name}
                            birdType={item.bird_type}
                            category={item.category}
                            eggType={item.egg_type}
                            eggImageUrl={item.egg_image_url}
                          />
                        </td>
                        <td className="max-w-[220px] truncate px-4 py-2.5 text-[#737B72]" title={item.origin || undefined}>{item.origin || '—'}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{item.batches_count}</td>
                        <td className="px-4 py-2.5">
                          <button type="button" onClick={() => toggleActive(item)} className={`rounded-md px-2 py-0.5 text-xs font-semibold ${item.is_active ? 'bg-[#EDF2E8] text-[#34472D]' : 'bg-[#F1F3EE] text-[#737B72]'}`} title="Clique para alterar">
                            {item.is_active ? 'Ativa' : 'Inativa'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            {specs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : item.id)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#34472D] transition-colors hover:bg-[#EDF2E8]"
                                title="Ver ficha completa"
                              >
                                {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                <span>Ficha</span>
                              </button>
                            )}
                            <button type="button" onClick={() => startEdit(item)} className="rounded-md p-1.5 text-[#637C45] transition-colors hover:bg-[#EDF2E8] hover:text-[#34472D]" title="Editar" aria-label={`Editar ${item.genetic_name}`}><Pencil className="h-4 w-4" /></button>
                            <button type="button" onClick={() => setDeleteTarget(item)} className="rounded-md p-1.5 text-[#C65353] transition-colors hover:bg-[#FBF2F1]" title="Apagar" aria-label={`Apagar ${item.genetic_name}`}><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && specs.length > 0 && (
                        <tr key={`${item.id}-specs`} className="bg-[#F8F9F6]">
                          <td colSpan={7} className="px-4 py-3.5">
                            <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                              {specs.map(([label, val]) => (
                                <div key={label}>
                                  <dt className="font-semibold text-[#34472D]">{label}</dt>
                                  <dd className="mt-0.5 text-[#292F29]">{val}</dd>
                                </div>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Apagar genética"
        message={deleteTarget ? `Apagar «${deleteTarget.genetic_name}»? Só é possível se nenhum lote a usar; caso contrário, desative-a.` : ''}
        confirmText="Apagar"
        cancelText="Cancelar"
        isDangerous
        isLoading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}