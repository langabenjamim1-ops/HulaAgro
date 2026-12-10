'use client'

import Link from 'next/link'
import { BriefcaseBusiness, CalendarDays, Clock3, FileText, Star, Users, Wallet } from 'lucide-react'

export type HrArea =
  | 'employees'
  | 'users'
  | 'payroll'
  | 'vacation'
  | 'contracts'
  | 'evaluations'
  | 'time-bank'

const ITEMS: Array<{ id: HrArea; label: string; href: string; icon: typeof Users }> = [
  { id: 'employees', label: 'Funcionários', href: '/modules/hr/employees', icon: Users },
  { id: 'users', label: 'Utilizadores', href: '/modules/hr/users', icon: BriefcaseBusiness },
  { id: 'payroll', label: 'Folha salarial', href: '/modules/hr/payroll', icon: Wallet },
  { id: 'vacation', label: 'Férias e ausências', href: '/modules/hr/vacation', icon: CalendarDays },
  { id: 'contracts', label: 'Contratos', href: '/modules/hr/contracts', icon: FileText },
  { id: 'evaluations', label: 'Avaliações', href: '/modules/hr/evaluations', icon: Star },
  { id: 'time-bank', label: 'Banco de horas', href: '/modules/hr/time-bank', icon: Clock3 },
]

export default function HrNav({ active }: { active: HrArea }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E8E2] bg-white px-4 py-3 text-xs">
      <span className="font-semibold text-[#737B72]">Áreas de RH:</span>
      {ITEMS.map(({ id, label, href, icon: Icon }) => (
        <Link
          key={id}
          href={href}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
            active === id ? 'bg-primary text-white' : 'bg-[#F8F9F6] text-[#292F29] hover:bg-[#EDF2E8]'
          }`}
        >
          <Icon className={`h-3.5 w-3.5 ${active === id ? 'text-white' : 'text-[#34472D]'}`} />
          {label}
        </Link>
      ))}
    </div>
  )
}
