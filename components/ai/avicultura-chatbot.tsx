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
      className="fixed bottom-6 right-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#3F3E4D] text-white shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2FB394] focus-visible:ring-offset-2 z-40"
    >
      <MessageCircle className="h-5 w-5" />
    </button>
  )
  }

  return (
    <div className="fixed bottom-6 right-6 w-96 max-w-[calc(100vw-24px)] h-[600px] bg-white rounded-xl shadow-card border border-[#E7EAE5] flex flex-col z-50 overflow-hidden">
      {/* Header */}
      <div className="bg-[#3F3E4D] text-white px-4 py-4 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-lg">Assistente Avícola</h3>
        <p className="text-xs opacity-90">Gestão do aviário e estado do sistema</p>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          aria-label="Fechar assistente"
          className="rounded-lg p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-xs px-4 py-3 rounded-lg shadow-sm ${
                msg.role === 'user'
                  ? 'bg-primary text-white rounded-br-none'
                  : 'bg-white border border-[#E3E9F5] text-[#3A4256] rounded-bl-none'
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
            <div className="rounded-lg rounded-bl-none border border-[#E7EAE5] bg-white px-4 py-2 text-sm text-[#6B7488]">
              A responder…
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-[#E7EAE5] p-4 bg-white space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Pergunte sobre sua fazenda..."
            className="flex-1 px-4 py-2 border border-[#E3E9F5] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm bg-white"
            disabled={isLoading}
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading || !input.trim()}
            className="rounded-lg bg-primary p-2 text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {/* Quick suggestions */}
        {messages.length <= 2 && (
          <div className="space-y-1">
            <p className="text-xs text-[#2FB394] font-medium">Exemplos:</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                'Como controlar saudade?',
                'Qual ração para poedeiras?',
                'Temperatura ideal?',
                'Sintomas de doença?',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setInput(suggestion)
                  }}
                  className="rounded border border-[#D5DDEE] bg-white px-2 py-1 text-xs text-[#3A4256] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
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
