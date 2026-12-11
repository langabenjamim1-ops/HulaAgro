import { redirect } from 'next/navigation'

// O ciclo de vida dos lotes (baixas, terminar, reabrir) passou para Gestão de lotes.
export default function Page() {
  redirect('/modules/batches/list')
}
