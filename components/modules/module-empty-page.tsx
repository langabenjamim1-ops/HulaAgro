import { Database } from 'lucide-react'

export function ModuleEmptyPage({ title, description, requirement = 'Quando houver registos reais nesta área, serão apresentados aqui.' }: { title: string; description: string; requirement?: string }) {
  return <div className="space-y-5 pb-8">
    <section className="border-b border-[#E3E9F5] pb-4"><h1 className="text-2xl font-bold text-[#3A4256]">{title}</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-[#6B7488]">{description}</p></section>
    <section className="rounded-xl border border-[#E3E9F5] bg-white px-6 py-12 text-center shadow-sm"><Database className="mx-auto h-9 w-9 text-[#9AA4BA]" /><h2 className="mt-3 font-bold text-[#3A4256]">Sem dados registados</h2><p className="mx-auto mt-1 max-w-xl text-sm leading-6 text-[#6B7488]">{requirement}</p></section>
  </div>
}
