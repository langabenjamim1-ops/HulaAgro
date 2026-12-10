'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Check,
  CheckCheck,
  ChevronDown,
  Leaf,
  MessageCircle,
  Minus,
  Send,
  ShieldCheck,
  Sparkles,
  Thermometer,
  X,
  TrendingUp,
  HeartPulse,
  Calculator,
  Copy,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import Image from 'next/image'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

const QUICK_SUGGESTIONS = [
  { label: 'Como controlar sanidade?', icon: ShieldCheck },
  { label: 'Temperatura ideal?', icon: Thermometer },
  { label: 'Como melhorar a produção?', icon: TrendingUp },
  { label: 'Qual ração para poedeiras?', icon: Leaf },
  { label: 'Como calcular o FCR?', icon: Calculator },
  { label: 'Como reduzir mortalidade?', icon: HeartPulse },
]

const INITIAL_MESSAGE: Message = {
  role: 'assistant',
  content:
    'Olá! Sou o assistente inteligente do **HULA Agro**, com acesso aos dados da sua exploração. Posso ajudar a analisar:\n\n- Dados de lotes e contagem de aves\n- Taxas de mortalidade e saúde\n- Consumo de ração e FCR\n- Registos de vacinação\n- Análise financeira\n- Relatórios de produção\n\nComo posso ajudar hoje?',
}

export function AviculturaChatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showTooltip, setShowTooltip] = useState(true)
  const [showAllSuggestions, setShowAllSuggestions] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, isLoading, isOpen, isMinimized])

  useEffect(() => {
    if (isOpen && !isMinimized) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 220)
      return () => window.clearTimeout(timer)
    }
  }, [isOpen, isMinimized])

  const handleSendMessage = async (messageText = input) => {
    const trimmed = messageText.trim()
    if (!trimmed || isLoading) return

    const userMessage: Message = { role: 'user', content: trimmed }
    const conversation = [...messages, userMessage]
    setMessages(conversation)
    setInput('')
    setIsLoading(true)

    try {
      const response = await fetch('/api/ai/advanced-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversation }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Falha ao obter resposta.')

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.content || data.message || 'Não foi possível interpretar a resposta.' },
      ])
    } catch (error) {
      console.error('[Hula Agro] Chat error:', error)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: error instanceof Error ? error.message : 'Não foi possível obter uma resposta. Tente novamente.',
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void handleSendMessage()
    }
  }

  const startNewConversation = () => {
    setMessages([INITIAL_MESSAGE])
    setInput('')
    setShowAllSuggestions(false)
    setCopiedIndex(null)
    setIsMinimized(false)
  }

  const copyMessage = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedIndex(index)
      window.setTimeout(() => setCopiedIndex(null), 1800)
    } catch {
      setCopiedIndex(null)
    }
  }

  const openChat = () => {
    setIsOpen(true)
    setIsMinimized(false)
    setShowTooltip(false)
  }

  return (
    <>
      {!isOpen && (
        <div className="hula-chat-launcher-wrap">
          {showTooltip && (
            <div className="hula-chat-tooltip" role="status">
              <span className="hula-chat-tooltip-title">Assistente Hula</span>
              <span>Pergunte sobre a sua produção</span>
              <span className="hula-chat-tooltip-arrow" />
            </div>
          )}
          <button
            type="button"
            onClick={openChat}
            aria-label="Abrir Assistente Avícola"
            className="hula-chat-launcher"
          >
            <span className="hula-chat-launcher-aura" />
            <span className="hula-chat-launcher-core">
              <Image src="/ai/assistente-galinha.png" alt="Assistente Avícola Hula Agro" fill sizes="58px" priority className="hula-chat-hen-image" />
              <Sparkles className="hula-chat-launcher-sparkle" aria-hidden="true" />
            </span>
            <span className="hula-chat-online-dot" />
          </button>
        </div>
      )}

      {isOpen && (
        <section
          className={`hula-chat-window ${isMinimized ? 'hula-chat-window-minimized' : ''} ${isExpanded ? 'hula-chat-window-expanded' : ''}`}
          aria-label="Assistente Avícola"
          aria-live="polite"
        >
          <header className="hula-chat-header">
            <div className="hula-chat-brand-avatar">
              <span className="hula-chat-avatar-glow" />
              <Image src="/ai/assistente-galinha.png" alt="Galinha do Assistente Hula Agro" fill sizes="54px" priority className="hula-chat-hen-image" />
              <span className="hula-chat-avatar-status" />
            </div>
            <div className="hula-chat-heading">
              <h2>Assistente Avícola</h2>
              <p><span className="hula-chat-status-dot" /> Online</p>
            </div>
            <div className="hula-chat-header-actions">
              <button type="button" onClick={startNewConversation} aria-label="Nova conversa" title="Nova conversa">
                <RotateCcw size={17} />
              </button>
              <button type="button" onClick={() => setIsExpanded((value) => !value)} aria-label={isExpanded ? 'Reduzir janela' : 'Expandir janela'} title={isExpanded ? 'Reduzir' : 'Expandir'}>
                {isExpanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
              <button type="button" onClick={() => setIsMinimized((value) => !value)} aria-label={isMinimized ? 'Expandir chat' : 'Minimizar chat'}>
                {isMinimized ? <ChevronDown size={19} /> : <Minus size={19} />}
              </button>
              <button type="button" onClick={() => { setIsOpen(false); setIsMinimized(false) }} aria-label="Fechar assistente">
                <X size={20} />
              </button>
            </div>
          </header>

          {!isMinimized && (
            <>
              <div className="hula-chat-messages">
                <div className="hula-chat-date-label">ASSISTENTE HULA AGRO</div>
                {messages.map((message, index) => (
                  <div key={`${index}-${message.role}`} className={`hula-chat-message-row ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                    {message.role === 'assistant' && (
                      <div className="hula-chat-message-avatar">
                        <Image src="/ai/assistente-galinha.png" alt="Assistente" fill sizes="29px" className="hula-chat-hen-image" />
                      </div>
                    )}
                    <div className={`hula-chat-bubble ${message.role === 'user' ? 'hula-chat-bubble-user' : 'hula-chat-bubble-assistant'}`}>
                      {message.role === 'assistant' && index > 0 && (
                        <button type="button" className="hula-chat-copy" onClick={() => void copyMessage(message.content, index)} aria-label="Copiar resposta" title="Copiar resposta">
                          {copiedIndex === index ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedIndex === index ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      )}
                      <div className="hula-chat-markdown">
                        <ReactMarkdown
                          components={{
                            p: ({ children }) => <p>{children}</p>,
                            ul: ({ children }) => <ul>{children}</ul>,
                            ol: ({ children }) => <ol>{children}</ol>,
                            li: ({ children }) => <li>{children}</li>,
                            strong: ({ children }) => <strong>{children}</strong>,
                            h1: ({ children }) => <h3>{children}</h3>,
                            h2: ({ children }) => <h3>{children}</h3>,
                            h3: ({ children }) => <h3>{children}</h3>,
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                      <div className={`hula-chat-message-meta ${message.role === 'user' ? 'user-meta' : ''}`}>
                        <span>{new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })}</span>
                        {message.role === 'user' && <CheckCheck size={13} />}
                      </div>
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="hula-chat-message-row is-assistant">
                    <div className="hula-chat-message-avatar">
                      <Image src="/ai/assistente-galinha.png" alt="Assistente" fill sizes="29px" className="hula-chat-hen-image" />
                    </div>
                    <div className="hula-chat-typing" aria-label="Assistente a escrever">
                      <span /><span /><span />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {messages.length <= 1 && (
                <div className="hula-chat-suggestions">
                  <div className="hula-chat-suggestions-title"><Sparkles size={15} /> Sugestões rápidas</div>
                  <div className="hula-chat-suggestions-grid">
                    {QUICK_SUGGESTIONS.slice(0, showAllSuggestions ? QUICK_SUGGESTIONS.length : 4).map(({ label, icon: Icon }) => (
                      <button key={label} type="button" onClick={() => void handleSendMessage(label)} disabled={isLoading}>
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="hula-chat-more-suggestions" onClick={() => setShowAllSuggestions((value) => !value)}>
                    {showAllSuggestions ? 'Mostrar menos' : 'Ver mais sugestões'} <ChevronDown size={14} className={showAllSuggestions ? 'is-rotated' : ''} />
                  </button>
                </div>
              )}

              <form className="hula-chat-composer" onSubmit={(event) => { event.preventDefault(); void handleSendMessage() }}>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Pergunte sobre a sua produção..."
                  aria-label="Escreva a sua mensagem"
                  disabled={isLoading}
                />
                <button type="submit" disabled={isLoading || !input.trim()} aria-label="Enviar mensagem">
                  <Send size={18} />
                </button>
              </form>
              <div className="hula-chat-footer-note"><Check size={12} /> Assistente Hula Agro · Informação da sua exploração</div>
            </>
          )}
        </section>
      )}

      <style jsx global>{`
        .hula-chat-launcher-wrap { position: fixed; right: 26px; bottom: 26px; z-index: 80; }
        .hula-chat-launcher { position: relative; display: grid; width: 66px; height: 66px; place-items: center; border: 0; border-radius: 50%; background: transparent; cursor: pointer; isolation: isolate; animation: hula-chat-float 3.4s ease-in-out infinite; }
        .hula-chat-launcher-aura { position: absolute; inset: 0; z-index: -2; border-radius: inherit; background: rgba(71, 151, 76, .22); animation: hula-chat-pulse 2.4s ease-out infinite; }
        .hula-chat-hen-image { object-fit: cover; object-position: center; border-radius: inherit; }
        .hula-chat-launcher-core { position: relative; display: grid; width: 58px; height: 58px; place-items: center; overflow: hidden; border: 2px solid rgba(255,255,255,.92); border-radius: 50%; color: #fff; background: linear-gradient(145deg, #27683a, #0b3e24 72%); box-shadow: 0 7px 22px rgba(16, 67, 35, .34), inset 0 1px 0 rgba(255,255,255,.22); transition: transform .25s ease, box-shadow .25s ease; }
        .hula-chat-launcher-core:after { position: absolute; inset: -60% auto -60% -45%; width: 35%; content: ''; transform: rotate(25deg); background: linear-gradient(90deg, transparent, rgba(255,255,255,.48), transparent); animation: hula-chat-shine 4.5s ease-in-out infinite; }
        .hula-chat-launcher:hover .hula-chat-launcher-core { transform: scale(1.09); box-shadow: 0 9px 28px rgba(16, 67, 35, .45), 0 0 0 5px rgba(74, 160, 80, .13); }
        .hula-chat-launcher-sparkle { position: absolute; top: 8px; right: 8px; width: 13px; height: 13px; color: #c9f5a5; }
        .hula-chat-online-dot { position: absolute; right: 4px; bottom: 5px; width: 13px; height: 13px; border: 2px solid white; border-radius: 50%; background: #4bd16b; }
        .hula-chat-tooltip { position: absolute; right: 2px; bottom: 78px; display: flex; flex-direction: column; gap: 3px; width: max-content; max-width: 220px; padding: 10px 13px; border: 1px solid rgba(255,255,255,.12); border-radius: 12px; color: #eaf5ec; background: #103f25; box-shadow: 0 8px 24px rgba(12,43,25,.2); font-size: 11px; animation: hula-chat-tooltip-in .3s ease both; }
        .hula-chat-tooltip-title { font-size: 12px; font-weight: 700; }
        .hula-chat-tooltip-arrow { position: absolute; right: 21px; bottom: -6px; width: 12px; height: 12px; transform: rotate(45deg); background: #103f25; }
        .hula-chat-window { position: fixed; right: 26px; bottom: 26px; z-index: 81; display: flex; width: 400px; height: min(650px, calc(100dvh - 52px)); flex-direction: column; overflow: hidden; border: 1px solid #e1e9df; border-radius: 23px; background: #fff; box-shadow: 0 22px 65px rgba(24, 53, 32, .22), 0 4px 14px rgba(24, 53, 32, .08); animation: hula-chat-window-in .28s cubic-bezier(.2,.8,.2,1) both; }
        .hula-chat-window-minimized { height: auto; }
        .hula-chat-header { display: flex; min-height: 68px; align-items: center; gap: 10px; padding: 9px 13px; color: white; background: radial-gradient(circle at 85% 0%, rgba(105,163,84,.24), transparent 38%), linear-gradient(115deg, #174c2c, #063c22); }
        .hula-chat-brand-avatar { position: relative; display: grid; width: 42px; height: 42px; flex: 0 0 42px; place-items: center; border: 1px solid rgba(255,255,255,.45); border-radius: 50%; color: #174c2c; background: #e8f2df; overflow: visible; box-shadow: 0 3px 12px rgba(0,0,0,.12); }
        .hula-chat-avatar-glow { position: absolute; inset: -4px; border: 1px solid rgba(190,239,157,.65); border-radius: 50%; animation: hula-chat-avatar-pulse 3s ease-in-out infinite; }
        .hula-chat-avatar-status { position: absolute; right: -2px; bottom: -2px; width: 13px; height: 13px; border: 2px solid #174c2c; border-radius: 50%; background: #58d875; }
        .hula-chat-heading { min-width: 0; flex: 1; }
        .hula-chat-heading h2 { margin: 0; color: #fff; font-size: 14px; font-weight: 700; letter-spacing: -.02em; }
        .hula-chat-heading p { display: flex; align-items: center; gap: 6px; margin: 3px 0 0; color: rgba(255,255,255,.78); font-size: 10px; }
        .hula-chat-status-dot { width: 7px; height: 7px; border-radius: 50%; background: #71e18b; box-shadow: 0 0 0 3px rgba(113,225,139,.14); }
        .hula-chat-header-actions { display: flex; align-items: center; gap: 2px; }
        .hula-chat-header-actions button { display: grid; width: 29px; height: 29px; place-items: center; border: 0; border-radius: 9px; color: rgba(255,255,255,.88); background: transparent; cursor: pointer; transition: background .2s, color .2s; }
        .hula-chat-header-actions button:hover { color: #fff; background: rgba(255,255,255,.13); }
        .hula-chat-messages { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 16px; overflow-y: auto; padding: 17px 15px 12px; background: linear-gradient(180deg, #fbfdf9, #fff 42%); scrollbar-color: #d4e0d1 transparent; scrollbar-width: thin; }
        .hula-chat-date-label { align-self: center; margin-bottom: 2px; color: #94a28f; font-size: 9px; font-weight: 700; letter-spacing: .12em; }
        .hula-chat-message-row { display: flex; align-items: flex-end; gap: 8px; animation: hula-chat-message-in .22s ease both; }
        .hula-chat-message-row.is-user { justify-content: flex-end; }
        .hula-chat-message-avatar { position: relative; display: grid; width: 29px; height: 29px; flex: 0 0 29px; place-items: center; overflow: hidden; border: 1px solid #dcebd7; border-radius: 50%; color: #2b7040; background: #edf6e9; }
        .hula-chat-bubble { max-width: 85%; padding: 11px 13px 8px; border-radius: 16px; font-size: 13px; line-height: 1.55; overflow-wrap: anywhere; }
        .hula-chat-bubble-assistant { border: 1px solid #e7ece4; border-bottom-left-radius: 5px; color: #273229; background: #fff; box-shadow: 0 2px 7px rgba(31,63,38,.035); }
        .hula-chat-bubble-user { border: 1px solid #1b6335; border-bottom-right-radius: 5px; color: #fff; background: linear-gradient(135deg, #1b6538, #104a2a); box-shadow: 0 4px 10px rgba(24,91,48,.13); }
        .hula-chat-markdown p { margin: 0 0 8px; }
        .hula-chat-markdown p:last-child { margin-bottom: 0; }
        .hula-chat-markdown ul, .hula-chat-markdown ol { margin: 7px 0 9px; padding-left: 19px; }
        .hula-chat-markdown li { margin: 3px 0; padding-left: 2px; }
        .hula-chat-markdown li::marker { color: #4c9854; }
        .hula-chat-markdown strong { color: inherit; font-weight: 700; }
        .hula-chat-markdown h3 { margin: 9px 0 5px; font-size: 14px; font-weight: 700; }
        .hula-chat-message-meta { display: flex; align-items: center; justify-content: flex-end; gap: 4px; margin-top: 6px; color: #9aa59a; font-size: 9px; }
        .hula-chat-message-meta.user-meta { color: rgba(255,255,255,.7); }
        .hula-chat-typing { display: flex; align-items: center; gap: 4px; padding: 13px 15px; border: 1px solid #e7ece4; border-radius: 14px 14px 14px 5px; background: #fff; }
        .hula-chat-typing span { width: 6px; height: 6px; border-radius: 50%; background: #6c9c69; animation: hula-chat-typing 1s infinite ease-in-out; }
        .hula-chat-typing span:nth-child(2) { animation-delay: .15s; }
        .hula-chat-typing span:nth-child(3) { animation-delay: .3s; }
        .hula-chat-suggestions { padding: 10px 15px 13px; border-top: 1px solid #edf1eb; background: #fff; }
        .hula-chat-suggestions-title { display: flex; align-items: center; gap: 7px; margin-bottom: 9px; color: #285c35; font-size: 11px; font-weight: 700; }
        .hula-chat-suggestions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
        .hula-chat-suggestions-grid button { display: flex; min-height: 42px; align-items: center; gap: 8px; padding: 8px 9px; border: 1px solid #e0ebdc; border-radius: 11px; color: #31553a; background: #f5faf2; text-align: left; font-size: 10px; line-height: 1.3; cursor: pointer; transition: border-color .18s, background .18s, transform .18s; }
        .hula-chat-suggestions-grid button svg { flex: 0 0 auto; color: #4a8a4c; }
        .hula-chat-suggestions-grid button:hover { transform: translateY(-1px); border-color: #b7d2b0; background: #edf6e9; }
        .hula-chat-suggestions-grid button:disabled { cursor: not-allowed; opacity: .55; }
        .hula-chat-composer { display: flex; align-items: center; gap: 8px; padding: 12px 13px 8px; border-top: 1px solid #e9eee7; background: #fff; }
        .hula-chat-composer input { min-width: 0; height: 45px; flex: 1; padding: 0 14px; border: 1px solid #dfe8dc !important; border-radius: 14px !important; outline: none; color: #26342a; background: #fbfdf9 !important; font-size: 12px; box-shadow: none !important; transition: border-color .2s, box-shadow .2s; }
        .hula-chat-composer input::placeholder { color: #98a397; }
        .hula-chat-composer input:focus { border-color: #78a875 !important; box-shadow: 0 0 0 3px rgba(91,153,83,.12) !important; }
        .hula-chat-composer button { display: grid; width: 44px; height: 44px; flex: 0 0 44px; place-items: center; border: 0; border-radius: 14px; color: #fff; background: linear-gradient(145deg, #287342, #10472a); box-shadow: 0 4px 10px rgba(21,83,43,.2); cursor: pointer; transition: transform .18s, box-shadow .18s, opacity .18s; }
        .hula-chat-composer button:hover:not(:disabled) { transform: translateY(-1px) scale(1.03); box-shadow: 0 6px 15px rgba(21,83,43,.26); }
        .hula-chat-composer button:disabled { cursor: not-allowed; opacity: .42; box-shadow: none; }
        .hula-chat-footer-note { display: flex; align-items: center; justify-content: center; gap: 5px; padding: 0 10px 10px; color: #9aa69a; background: #fff; font-size: 9px; }
        .hula-chat-footer-note svg { color: #6e9b69; }
        .hula-chat-window-expanded { width: min(560px, calc(100vw - 52px)); height: min(780px, calc(100dvh - 52px)); }
        .hula-chat-copy { display: inline-flex; align-items: center; gap: 5px; float: right; margin: -2px -3px 5px 8px; padding: 5px 7px; border: 1px solid #e5ede2; border-radius: 8px; color: #66806a; background: #fbfdf9; font-size: 10px; cursor: pointer; transition: background .18s, color .18s, border-color .18s; }
        .hula-chat-copy:hover { color: #205b32; border-color: #c8ddc2; background: #f1f8ee; }
        .hula-chat-more-suggestions { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 9px auto 0; padding: 6px 10px; border: 0; color: #4e7951; background: transparent; font-size: 10px; font-weight: 650; cursor: pointer; }
        .hula-chat-more-suggestions:hover { color: #174c2c; }
        .hula-chat-more-suggestions svg { transition: transform .2s ease; }
        .hula-chat-more-suggestions svg.is-rotated { transform: rotate(180deg); }
        .hula-chat-header-actions button:focus-visible, .hula-chat-copy:focus-visible, .hula-chat-more-suggestions:focus-visible { outline: 2px solid #a8d39b; outline-offset: 2px; }
        @keyframes hula-chat-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        @keyframes hula-chat-pulse { 0% { transform: scale(.88); opacity: .65; } 75%,100% { transform: scale(1.38); opacity: 0; } }
        @keyframes hula-chat-shine { 0%,65% { left: -45%; } 88%,100% { left: 125%; } }
        @keyframes hula-chat-tooltip-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes hula-chat-window-in { from { opacity: 0; transform: translateY(14px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes hula-chat-message-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes hula-chat-typing { 0%,60%,100% { transform: translateY(0); opacity: .45; } 30% { transform: translateY(-4px); opacity: 1; } }
        @keyframes hula-chat-avatar-pulse { 0%,100% { opacity: .35; transform: scale(1); } 50% { opacity: .9; transform: scale(1.07); } }
        @media (max-width: 520px) {
          .hula-chat-launcher-wrap { right: 17px; bottom: 17px; }
          .hula-chat-launcher { width: 62px; height: 62px; }
          .hula-chat-launcher-core { width: 55px; height: 55px; }
          .hula-chat-window, .hula-chat-window-expanded { inset: 8px; width: auto; height: calc(100dvh - 16px); max-height: none; border-radius: 19px; }
          .hula-chat-header { min-height: 64px; padding: 8px 10px; gap: 8px; }
          .hula-chat-brand-avatar { width: 38px; height: 38px; flex-basis: 38px; }
          .hula-chat-heading h2 { font-size: 13px; }
          .hula-chat-heading p { font-size: 9px; margin-top: 2px; }
          .hula-chat-header-actions { gap: 0; }
          .hula-chat-header-actions button { width: 27px; height: 29px; }
          .hula-chat-suggestions-grid button { min-height: 39px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hula-chat-launcher, .hula-chat-launcher-aura, .hula-chat-launcher-core:after, .hula-chat-avatar-glow, .hula-chat-typing span { animation: none !important; }
          .hula-chat-window, .hula-chat-message-row, .hula-chat-tooltip { animation: none !important; }
          .hula-chat-more-suggestions svg { transition: none !important; }
          .hula-chat-launcher-core, .hula-chat-suggestions-grid button, .hula-chat-composer button { transition: none !important; }
        }
      `}</style>
    </>
  )
}
