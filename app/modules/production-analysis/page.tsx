import { redirect } from 'next/navigation'

// Análise da produção passou para o módulo Análises.
export default function ProductionAnalysisPage() {
  redirect('/modules/analysis/production')
}
