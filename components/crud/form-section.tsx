'use client'

interface FormSectionProps {
  title?: string
  children: React.ReactNode
  columns?: 1 | 2 | 3
}

export default function FormSection({ title, children, columns = 2 }: FormSectionProps) {
  const gridClass = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
  }[columns]

  return (
    <div className="bg-white border border-[#D5DDEE] p-4 sm:p-6 font-sans">
      {title && (
        <h3 className="text-sm sm:text-base font-bold text-[#3A4256] mb-4">{title}</h3>
      )}
      <div className={`grid ${gridClass} gap-4 sm:gap-6`}>
        {children}
      </div>
    </div>
  )
}

interface FormFieldProps {
  label: string
  required?: boolean
  error?: string
  children: React.ReactNode
}

export function FormField({ label, required, error, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs sm:text-sm font-semibold text-[#3A4256]">
        {label}
        {required && <span className="text-red-600 ml-1">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  )
}

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  required?: boolean
  error?: string
}

export function FormInput({ label, required, error, ...props }: FormInputProps) {
  return (
    <FormField label={label} required={required} error={error}>
      <input
        {...props}
        className="px-3 py-2 text-xs sm:text-sm border border-[#D5DDEE] rounded bg-white text-[#3A4256] placeholder-[#9AA4BA] focus:outline-none focus:border-[#6B7488]"
      />
    </FormField>
  )
}

interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  required?: boolean
  error?: string
  options: { value: string; label: string }[]
}

export function FormSelect({ label, required, error, options, ...props }: FormSelectProps) {
  return (
    <FormField label={label} required={required} error={error}>
      <select
        {...props}
        className="px-3 py-2 text-xs sm:text-sm border border-[#D5DDEE] rounded bg-white text-[#3A4256] focus:outline-none focus:border-[#6B7488]"
      >
        <option value="">Selecione uma opção</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </FormField>
  )
}

interface FormTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  required?: boolean
  error?: string
}

export function FormTextarea({ label, required, error, ...props }: FormTextareaProps) {
  return (
    <FormField label={label} required={required} error={error}>
      <textarea
        {...props}
        className="px-3 py-2 text-xs sm:text-sm border border-[#D5DDEE] rounded bg-white text-[#3A4256] placeholder-[#9AA4BA] focus:outline-none focus:border-[#6B7488] resize-none"
      />
    </FormField>
  )
}
