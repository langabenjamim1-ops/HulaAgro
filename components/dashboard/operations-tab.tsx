'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'

type ClassItem = { key: string; label: string; quantity: number; value: number; pricedUnits: number }

type Props = {
  loading: boolean
  period: string
  manejo: { records: string; water: string; weight: string; weightNote: string; mortality: string; waterStatus: string | null }
  stats: { classificationCount: number; totalUnits: number; totalValue: number; pricedUnits: number; hasPrices: boolean; classes: ClassItem[] }
  chart: ReactNode
}

const nf = (value: number, digits = 0) => value.toLocaleString('pt-MZ', { maximumFractionDigits: digits })
const CARD = 'min-w-0 rounded-xl border border-[#E5E8E2] bg-white'
const STATUS: Record<string, string> = { Normal: 'bg-[#E6F2E3] text-[#2F6B2A]', 'Atenção': 'bg-[#FBF0D5] text-[#8A6100]', 'Crítico': 'bg-[#FBE5E3] text-[#A32B20]' }

export function Header({ title, period, href, action }: { title: string; period: string; href: string; action: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <div><h2 className="text-lg font-bold text-[#292F29]">{title}</h2><p className="text-xs text-[#737B72]">{period}</p></div>
    <Link href={href} className="rounded-lg border border-[#34472D] px-3 py-1.5 text-sm font-semibold text-[#34472D] hover:bg-[#EDF2E8]">{action}</Link>
  </div>
}

/** Faixa de números principais: um só cartão, dividido por linhas finas. */
export function Figures({ items }: { items: { label: string; value: string; note: string }[] }) {
  return <dl className={`grid gap-px overflow-hidden bg-[#E5E8E2] sm:grid-cols-2 ${items.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} ${CARD}`}>
    {items.map((item) => <div key={item.label} className="bg-white p-4">
      <dt className="text-sm text-[#737B72]">{item.label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-[#292F29]">{item.value}</dd>
      <dd className="mt-1 text-xs text-[#737B72]">{item.note}</dd>
    </div>)}
  </dl>
}

export default function OperationsTab({ loading, period, manejo, stats, chart }: Props) {
  const show = (value: string) => (loading ? '—' : value)
  const total = stats.classes.reduce((sum, item) => sum + item.quantity, 0)

  return <div className="space-y-8" aria-busy={loading}>
    <section className="space-y-3">
      <Header title="Manejo diário" period={period} href="/modules/daily-management" action="Abrir manejo" />
      <Figures items={[
        { label: 'Registos de manejo', value: show(manejo.records), note: 'Observações e medições' },
        { label: 'Água consumida', value: show(manejo.water), note: 'Total registado no período' },
        { label: 'Último peso observado', value: show(manejo.weight), note: manejo.weightNote },
        { label: 'Mortalidade no manejo', value: show(manejo.mortality), note: 'Já incluída no total geral' },
      ]} />
      <div className="grid gap-3 xl:grid-cols-4">
        <div className={`p-4 xl:col-span-3 ${CARD}`}>{chart}</div>
        <div className={`flex flex-col items-start justify-center gap-3 p-4 ${CARD}`}>
          <h3 className="text-sm font-semibold text-[#292F29]">Qualidade da água</h3>
          <span className={`rounded-full px-4 py-1.5 text-lg font-bold ${STATUS[manejo.waterStatus ?? ''] ?? 'bg-[#F1F3EF] text-[#737B72]'}`}>{show(manejo.waterStatus ?? 'Sem registo')}</span>
          <p className="text-xs text-[#737B72]">Último estado informado durante o manejo.</p>
        </div>
      </div>
    </section>

    <section className="space-y-3">
      <Header title="Classificação" period={period} href="/modules/production/classification" action="Ver classificações" />
      <Figures items={[
        { label: 'Registos de classificação', value: show(nf(stats.classificationCount)), note: 'No período seleccionado' },
        { label: 'Unidades classificadas', value: show(nf(stats.totalUnits)), note: 'Ovos e aves' },
        { label: 'Valor potencial de venda', value: show(stats.hasPrices ? `MZN ${nf(stats.totalValue, 2)}` : '—'), note: stats.hasPrices && stats.pricedUnits ? `Média de MZN ${nf(stats.totalValue / stats.pricedUnits, 2)} por unidade` : 'Registe preços por classe' },
      ]} />
      <div className={`overflow-x-auto ${CARD}`}>
        {loading || !stats.classes.length
          ? <p className="py-12 text-center text-sm text-[#737B72]">{loading ? 'A carregar…' : stats.classificationCount ? 'Há registos sem detalhe das classes neste período.' : 'Não há classificações neste período.'}</p>
          : <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-[#F8F9F6] text-left text-[#737B72]"><tr>
              <th className="px-4 py-3 font-semibold">Classe</th><th className="w-2/5 px-4 py-3 font-semibold">Proporção</th>
              <th className="px-4 py-3 text-right font-semibold">Unidades</th>{stats.hasPrices && <th className="px-4 py-3 text-right font-semibold">Valor (MZN)</th>}
            </tr></thead>
            <tbody>{stats.classes.map((item) => {
              const share = total ? (item.quantity / total) * 100 : 0
              return <tr key={item.key} className="border-t border-[#E5E8E2]">
                <td className="px-4 py-3 font-medium text-[#292F29]">{item.label}</td>
                <td className="px-4 py-3"><div className="flex items-center gap-3"><div className="h-2 flex-1 rounded-full bg-[#EDF2E8]"><div className="h-2 rounded-full bg-[#556B3A]" style={{ width: `${share}%` }} /></div><span className="w-12 text-right tabular-nums text-[#737B72]">{nf(share, 1)}%</span></div></td>
                <td className="px-4 py-3 text-right tabular-nums">{nf(item.quantity)}</td>
                {stats.hasPrices && <td className="px-4 py-3 text-right font-semibold tabular-nums">{item.pricedUnits ? nf(item.value, 2) : '—'}</td>}
              </tr>
            })}</tbody>
          </table>}
      </div>
      {stats.classes.length > 0 && <p className="text-xs text-[#737B72]">Mostra até 8 classes; a proporção é calculada entre as classes listadas.{stats.hasPrices && ' O valor usa os preços guardados e não representa vendas confirmadas.'}{stats.hasPrices && stats.pricedUnits < stats.totalUnits && ` Parcial: ${nf(stats.totalUnits - stats.pricedUnits)} unidades sem preço.`}</p>}
    </section>
  </div>
}