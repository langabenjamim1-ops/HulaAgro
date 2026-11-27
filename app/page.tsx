import Link from 'next/link'

export default function Home() {
  return <main className="flex h-screen items-center justify-center overflow-y-auto bg-background px-5 py-10 text-foreground">
    <section className="w-full max-w-3xl rounded-[20px] bg-white p-8 shadow-card sm:p-12">
      <p className="text-xs font-bold tracking-[0.2em] text-brand-ink">HULA AGRO</p>
      <h1 className="mt-4 max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">Gestão avícola para a sua exploração</h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-[#6B7488]">Organize lotes, produção, saúde, ambiente e custos num só sistema. Crie uma conta para a sua empresa e associe o seu aviário.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/inscrever" className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-brand-hover">Inscrever a minha exploração</Link>
        <Link href="/entrar" className="rounded-lg border border-[#D5DDEE] px-5 py-3 text-sm font-semibold text-foreground hover:bg-brand-tint">Já tenho conta</Link>
      </div>
    </section>
  </main>
}
