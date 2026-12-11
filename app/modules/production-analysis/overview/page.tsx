import { redirect } from 'next/navigation'

// Análise da produção passou para o módulo Análises.
export default function ProductionAnalysisOverviewPage() {
  redirect('/modules/analysis/production')
}
