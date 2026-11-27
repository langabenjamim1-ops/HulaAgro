'use client'

import { Edit2, Trash2 } from 'lucide-react'

interface Column {
  key: string
  label: string
  render?: (value: any, row: any) => React.ReactNode
}

interface CRUDTableProps {
  columns: Column[]
  data: any[]
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  loading?: boolean
}

export default function CRUDTable({ columns, data, onEdit, onDelete, loading }: CRUDTableProps) {
  if (loading) return <div className="rounded-[20px] bg-white p-10 text-center shadow-card"><div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#E3E9F5] border-t-[#2FB394]" /><p className="text-sm text-[#6B7488]">A carregar registos…</p></div>
  if (!data?.length) return <div className="rounded-[20px] border border-dashed border-[#E3E9F5] bg-white px-6 py-12 text-center shadow-sm"><p className="font-semibold text-[#2FB394]">Ainda não há registos</p><p className="mt-1 text-sm text-[#6B7488]">Os registos adicionados a este módulo vão aparecer aqui.</p></div>

  return <div className="w-full overflow-hidden rounded-[20px] bg-white shadow-card"><div className="w-full overflow-x-auto"><table className="w-full min-w-[640px] font-sans text-sm">
    <thead className="border-b border-[#E3E9F5] bg-[#EDF1FB]"><tr>{columns.map((column) => <th key={column.key} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-[#6B7488]">{column.label}</th>)}<th className="px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wide text-[#6B7488]">Ações</th></tr></thead>
    <tbody>{data.map((row, index) => <tr key={row.id || index} className="border-b border-[#EDF1FB] transition-colors last:border-0 hover:bg-[#F4F7FE]">{columns.map((column) => <td key={column.key} className="px-5 py-3.5 text-[#3A4256]">{column.render ? column.render(row[column.key], row) : row[column.key] || '—'}</td>)}<td className="px-3 py-2.5"><div className="flex items-center justify-center gap-1"><button type="button" onClick={() => onEdit(row.id)} className="rounded-lg p-2 transition-colors hover:bg-[#E3F5F0]" title="Editar" aria-label={`Editar registo ${row.id}`}><Edit2 className="h-4 w-4 text-[#2FB394]" /></button><button type="button" onClick={() => onDelete(row.id)} className="rounded-lg p-2 transition-colors hover:bg-red-50" title="Remover" aria-label={`Remover registo ${row.id}`}><Trash2 className="h-4 w-4 text-red-600" /></button></div></td></tr>)}</tbody>
  </table></div></div>
}
