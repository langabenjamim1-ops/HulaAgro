import { redirect } from 'next/navigation'

export default function ProductionPage() {
  redirect('/modules/production/layers')
}
