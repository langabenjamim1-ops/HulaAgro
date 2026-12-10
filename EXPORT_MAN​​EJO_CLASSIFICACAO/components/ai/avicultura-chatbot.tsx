'use client'

import { useState, useRef, useEffect } from 'react'
import { MessageCircle, X, Send } from 'lucide-react'
import ReactMarkdown from 'react-markdown'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

export function AviculturaChatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content:
        'Olá! Sou o assistente inteligente do HULA Agro com acesso aos dados reais da sua fazenda. Posso analisar:\n\n• Dados de lotes e contagem de aves\n• Taxas de mortalidade e saúde\n• Consumo de ração e FCR\n• Registros de vacinação\n• Análise financeira\n• Gerar relatórios\n\nComo posso ajudar? Pergunte sobre qualquer aspecto da sua criação!',
    },
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return

    const userMessage: Message = { role: 'user', content: input }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const response = await fetch('/api/ai/advanced-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage],
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Falha ao obter resposta')
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.content || data.message,
        },
      ])
    } catch (error) {
      console.error('[v0] Chat error:', error)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            error instanceof Error ? error.message : 'Não foi possível obter uma resposta. Tente novamente.',
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  if (!isOpen) {
  return (
    <button
      onClick={() => setIsOpen(true)}
      aria-label="Abrir assistente avícola"
      className="fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-md transition-all hover:bg-brand-hover hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-5 w-5" />
    </button>
  )
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex h-[600px] w-96 max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-[#E5E8E2] bg-white shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between bg-primary px-4 py-3.5 text-white">
        <div>
          <h3 className="font-heading text-base font-semibold">Assistente Avícola</h3>
          <p className="text-xs text-white/80">Gestão do aviário e estado do sistema</p>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          aria-label="Fechar assistente"
          className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#F8F9F6] p-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-lg px-3.5 py-2.5 ${
                msg.role === 'user'
                  ? 'rounded-br-none bg-primary text-white'
                  : 'rounded-bl-none border border-[#E5E8E2] bg-white text-[#292F29]'
              }`}
            >
              <div className="text-sm leading-relaxed whitespace-pre-wrap">
                {msg.content}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="rounded-lg rounded-bl-none border border-[#E5E8E2] bg-white px-4 py-2 text-sm text-[#737B72]">
              A responder…
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="space-y-3 border-t border-[#E5E8E2] bg-white p-3.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Pergunte sobre sua fazenda..."
            className="h-9 flex-1 rounded-lg border border-[#E5E8E2] bg-white px-3 text-sm text-[#292F29] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            disabled={isLoading}
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading || !input.trim()}
            aria-label="Enviar mensagem"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {/* Quick suggestions */}
        {messages.length <= 2 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#637C45]">Sugestões rápidas</p>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                'Como controlar sanidade?',
                'Qual ração para poedeiras?',
                'Temperatura ideal?',
                'Sintomas de doença?',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setInput(suggestion)
                  }}
                  className="rounded-md border border-[#E5E8E2] bg-[#F8F9F6] px-2.5 py-1.5 text-left text-xs font-medium text-[#292F29] transition-colors hover:border-primary/40 hover:bg-[#EDF2E8] hover:text-[#34472D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
