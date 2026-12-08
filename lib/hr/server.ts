import { getAdmin } from '@/lib/batches/server'

export async function ownsEmployee(admin: ReturnType<typeof getAdmin>, farmId: string, employeeId: string) {
  const { data } = await admin
    .from('employee_records')
    .select('id')
    .eq('id', employeeId)
    .eq('farm_id', farmId)
    .maybeSingle()
  return Boolean(data)
}

export function flattenEmployeeRef(row: Record<string, unknown>) {
  const emp = row.employee_records as { id?: string; employee_name?: string; position?: string } | null | undefined
  return {
    ...row,
    employee_name: emp?.employee_name ?? null,
    employee_position: emp?.position ?? null,
  }
}

export function hrMigrationError(error: { code?: string; message?: string }, tableName: string) {
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return `A tabela ${tableName} ainda não existe no Supabase. Execute supabase/migrations/16_hr_evaluations_time_bank.sql no SQL Editor.`
  }
  return error.message || `Erro na base de dados (${tableName}).`
}
