import { redirect } from 'next/navigation'

// Análise da produção passou para o módulo Análises.
export default function ProductionAnalysisReportsPage() {
  redirect('/modules/analysis/reports')
}
