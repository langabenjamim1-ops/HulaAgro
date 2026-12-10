'use client'

import { Edit2, Trash2 } from 'lucide-react'

interface Column {
  key: string
  label: string
  align?: 'left' | 'right' | 'center'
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
  if (loading) {
    return (
      <div className="rounded-xl border border-[#E5E8E2] bg-white p-10 text-center">
        <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#E5E8E2] border-t-primary" />
        <p className="text-sm text-[#737B72]">A carregar registos…</p>
      </div>
    )
  }
  if (!data?.length) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5E8E2] bg-white px-6 py-12 text-center">
        <p className="font-medium text-primary">Ainda não há registos</p>
        <p className="mt-1 text-sm text-[#737B72]">Os registos adicionados a este módulo vão aparecer aqui.</p>
      </div>
    )
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border border-[#E5E8E2] bg-white">
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[640px] font-sans text-sm">
          <thead className="border-b border-[#E5E8E2] bg-[#EDF2E8]/60">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#737B72] ${
                    column.align === 'right' ? 'text-right' : column.align === 'center' ? 'text-center' : 'text-left'
                  }`}
                >
                  {column.label}
                </th>
              ))}
              <th className="w-20 px-4 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[#737B72]">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E8E2]">
            {data.map((row, index) => (
              <tr key={row.id || index} className="transition-colors hover:bg-[#F8F9F6]">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-2.5 text-[#292F29] ${
                      column.align === 'right' ? 'text-right tabular-nums' : column.align === 'center' ? 'text-center' : 'text-left'
                    }`}
                  >
                    {column.render ? column.render(row[column.key], row) : row[column.key] || '—'}
                  </td>
                ))}
                <td className="px-3 py-2">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(row.id)}
                      className="rounded-md p-1.5 text-[#637C45] transition-colors hover:bg-[#EDF2E8] hover:text-[#34472D]"
                      title="Editar"
                      aria-label={`Editar registo ${row.id}`}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(row.id)}
                      className="rounded-md p-1.5 text-[#C65353] transition-colors hover:bg-[#FBF2F1]"
                      title="Remover"
                      aria-label={`Remover registo ${row.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
