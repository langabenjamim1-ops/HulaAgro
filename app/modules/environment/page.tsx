import { redirect } from 'next/navigation'

export default function EnvironmentPage() {
  redirect('/modules/environment/temperature')
}
