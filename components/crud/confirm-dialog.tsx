'use client'

import { AlertCircle, X } from 'lucide-react'

interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  isLoading?: boolean
  onConfirm: () => void
  onCancel: () => void
  isDangerous?: boolean
  children?: React.ReactNode
}

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isLoading = false,
  onConfirm,
  onCancel,
  isDangerous = false,
  children
}: ConfirmDialogProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded border border-[#D5DDEE] max-w-md w-full font-sans">
        <div className="flex items-start justify-between p-4 sm:p-6 border-b border-[#D5DDEE]">
          <div className="flex items-center gap-3">
            <AlertCircle className={`w-5 h-5 ${isDangerous ? 'text-red-600' : 'text-[#3A4256]'}`} />
            <h2 className="text-sm sm:text-base font-bold text-[#3A4256]">{title}</h2>
          </div>
          <button
            onClick={onCancel}
            className="p-1 hover:bg-[#F4F7FE] rounded"
            disabled={isLoading}
          >
            <X className="w-5 h-5 text-[#6B7488]" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          <p className="text-xs sm:text-sm text-[#6B7488]">{message}</p>
          {children && <div className="mt-4">{children}</div>}
        </div>

        <div className="flex gap-3 p-4 sm:p-6 border-t border-[#D5DDEE] justify-end">
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 text-xs sm:text-sm border border-[#D5DDEE] text-[#3A4256] rounded hover:bg-[#F4F7FE] transition-colors disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 text-xs sm:text-sm text-white rounded transition-colors disabled:opacity-50 ${
              isDangerous
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#3A4256] hover:bg-brand-hover'
            }`}
          >
            {isLoading ? 'Processando...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
