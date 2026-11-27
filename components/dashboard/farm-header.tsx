'use client'

import { useState } from 'react'
import { Cloud, Calendar } from 'lucide-react'

export default function FarmHeader() {
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0])
  
  const today = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  return (
    <div className="bg-white border border-[#D5DDEE] p-3 sm:p-5 font-sans">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0">
        <div className="w-full sm:w-auto">
          <h1 className="text-lg sm:text-xl font-bold text-[#3A4256] font-sans">Seu Galpão</h1>
          <p className="text-xs text-[#6B7488] font-sans capitalize mt-1">{today}</p>
        </div>
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
          {/* Date Filter */}
          <div className="flex items-center gap-2 px-3 py-2 bg-[#F4F7FE] border border-[#D5DDEE] rounded">
            <Calendar className="w-4 h-4 text-[#3A4256]" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="text-xs text-[#3A4256] font-medium bg-transparent outline-none font-sans"
            />
          </div>

          {/* Weather Info */}
          <div className="flex items-center gap-2 px-3 py-2 bg-[#D5DDEE] border border-[#D5DDEE] rounded">
            <Cloud className="w-4 h-4 text-[#3A4256]" />
            <span className="text-xs font-medium text-[#3A4256] font-sans">22°C</span>
          </div>
        </div>
      </div>
    </div>
  )
}
