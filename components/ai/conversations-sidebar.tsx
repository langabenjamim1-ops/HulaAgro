'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MessageSquare, Plus, Trash2 } from 'lucide-react'

interface Conversation {
  id: string
  title: string
  created_at: string
}

interface ConversationsSidebarProps {
  activeId?: string
  onNewChat?: () => void
}

export function ConversationsSidebar({ activeId, onNewChat }: ConversationsSidebarProps) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchConversations()
  }, [])

  const fetchConversations = async () => {
    try {
      const response = await fetch('/api/ai/conversations')
      if (response.ok) {
        const data = await response.json()
        setConversations(data)
      }
    } catch (error) {
      console.error('Erro ao buscar conversas:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Deseja deletar esta conversa?')) return

    try {
      const response = await fetch(`/api/ai/conversations/${id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setConversations(conversations.filter((c) => c.id !== id))
      }
    } catch (error) {
      console.error('Erro ao deletar conversa:', error)
    }
  }

  return (
    <div className="w-64 bg-white border-r border-[#E5E8E2] flex flex-col h-screen">
      {/* Header */}
      <div className="p-4 border-b border-[#E5E8E2]">
        <button
          onClick={onNewChat}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-medium text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
        >
          <Plus className="w-4 h-4" />
          Nova Conversa
        </button>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-gray-500 text-sm">Carregando...</div>
        ) : conversations.length === 0 ? (
          <div className="p-4 text-center text-gray-500 text-sm">Nenhuma conversa ainda</div>
        ) : (
          <div className="space-y-2 p-2">
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group flex items-center gap-2 px-3 py-2 rounded-lg ${
                  activeId === conversation.id
                    ? 'bg-[#F8F9F6] border-l-4 border-primary'
                    : 'bg-white'
                }`}
              >
                <MessageSquare className="w-4 h-4 text-[#292F29] flex-shrink-0" />
                <Link
                  href={`/modules/ai-consultiva?conversation=${conversation.id}`}
                  className="flex-1 truncate text-sm text-gray-900 focus-visible:outline-none focus-visible:underline"
                  title={conversation.title}
                >
                  {conversation.title}
                </Link>
                <button
                  onClick={() => handleDelete(conversation.id)}
                  aria-label={`Eliminar conversa ${conversation.title}`}
                  className="flex p-1 text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
