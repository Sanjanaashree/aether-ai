import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Edit3,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2
} from "lucide-react";
import { apiRequest, streamConversationMessage } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button } from "../../components/ui/Primitives";

interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  provider?: string;
  model?: string;
  attachments?: Array<{ id: string; filename: string; mimeType: string }>;
}

interface ConversationSummary {
  id: string;
  title: string;
  provider: "gemini" | "openai";
  model: string;
  isSaved: boolean;
  updatedAt: string;
}

export function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { models, selectedProvider, selectedModel, setSelectedModel, loadGatewayData } =
    useAppStore();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(searchParams.get("id"));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [input, setInput] = useState("");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<
    Array<{ id: string; filename: string }>
  >([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initialPromptHandled = useRef(false);

  async function loadConversations(q = "") {
    const res = await apiRequest<{ conversations: ConversationSummary[] }>(
      `/api/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`
    );
    setConversations(res.conversations);
  }

  async function loadConversation(id: string) {
    const res = await apiRequest<{
      conversation: ConversationSummary & { messages: ChatMessage[] };
    }>(`/api/conversations/${id}`);
    setMessages(res.conversation.messages);
    setSelectedModel(res.conversation.provider, res.conversation.model);
  }

  useEffect(() => {
    loadConversations(historySearch);
  }, [historySearch]);

  useEffect(() => {
    const urlId = searchParams.get("id");
    if (urlId) {
      setActiveId(urlId);
      loadConversation(urlId).catch(() => null);
    }
  }, [searchParams]);

  useEffect(() => {
    const urlPrompt = searchParams.get("prompt");
    const urlId = searchParams.get("id");
    if (urlPrompt && urlId && !initialPromptHandled.current) {
      initialPromptHandled.current = true;
      sendMessage(urlPrompt, urlId);
      setSearchParams({ id: urlId });
    }
  }, [searchParams]);

  async function createNewChat() {
    const res = await apiRequest<{ conversation: ConversationSummary }>("/api/conversations", {
      method: "POST",
      body: JSON.stringify({
        title: "New Conversation",
        provider: selectedProvider,
        model: selectedModel
      })
    });
    setActiveId(res.conversation.id);
    setMessages([]);
    setSearchParams({ id: res.conversation.id });
    await loadConversations(historySearch);
    return res.conversation.id;
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await apiRequest<{ file: { id: string; filename: string } }>(
        "/api/files/upload",
        { method: "POST", body: form }
      );
      setPendingAttachments((prev) => [...prev, res.file]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "File upload failed.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function sendMessage(overrideText?: string, overrideConvId?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;
    setError("");

    let targetId = overrideConvId || activeId;
    if (!targetId) {
      targetId = await createNewChat();
    }

    if (!overrideText) setInput("");
    const attachIds = pendingAttachments.map((a) => a.id);
    setPendingAttachments([]);

    if (editingMsgId) {
      const idx = messages.findIndex((m) => m.id === editingMsgId);
      if (idx >= 0) {
        setMessages(messages.slice(0, idx));
      }
    }

    const tempUserId = `temp-user-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempUserId, role: "USER", content: text }]);
    setStreaming(true);
    setStreamContent("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamConversationMessage(
        targetId,
        {
          content: text,
          provider: selectedProvider,
          model: selectedModel,
          selectionPolicy: "explicit",
          attachmentIds: attachIds,
          ...(editingMsgId ? { editMessageId: editingMsgId } : {})
        },
        {
          onDelta: (delta) => setStreamContent((s) => s + delta),
          onError: (err) => setError(err.message),
          onDone: () => {
            setStreamContent("");
          }
        },
        controller.signal
      );
      setEditingMsgId(null);
      await loadConversation(targetId);
      await loadConversations(historySearch);
      await loadGatewayData();
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Streaming failed.");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  async function handleRegenerate() {
    if (!activeId || streaming) return;
    setError("");
    setStreaming(true);
    try {
      await apiRequest(`/api/conversations/${activeId}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ provider: selectedProvider, model: selectedModel })
      });
      await loadConversation(activeId);
      await loadGatewayData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Regeneration failed.");
    } finally {
      setStreaming(false);
    }
  }

  async function handleDelete(id: string) {
    await apiRequest(`/api/conversations/${id}`, { method: "DELETE" });
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
      setSearchParams({});
    }
    await loadConversations(historySearch);
  }

  async function handleSaveRename(id: string) {
    if (!renameTitle.trim()) return;
    await apiRequest(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: renameTitle.trim() })
    });
    setRenamingId(null);
    await loadConversations(historySearch);
  }

  async function toggleBookmark(conv: ConversationSummary) {
    await apiRequest(`/api/conversations/${conv.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isSaved: !conv.isSaved })
    });
    await loadConversations(historySearch);
  }

  function copyText(id: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="flex h-[calc(100vh-5.5rem)] gap-4">
      {/* Left Conversation History Rail */}
      <div className="hidden md:flex w-64 shrink-0 flex-col rounded-2xl border border-white/8 bg-[#0b0d14] p-3">
        <Button onClick={createNewChat} size="sm" className="w-full">
          <Plus className="h-3.5 w-3.5" /> New Conversation
        </Button>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-[#07080d] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-zinc-500" />
          <input
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search history..."
            className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
          />
        </div>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors ${
                activeId === c.id
                  ? "bg-violet-500/15 text-violet-100 border border-violet-500/30"
                  : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
              }`}
            >
              {renamingId === c.id ? (
                <input
                  autoFocus
                  value={renameTitle}
                  onChange={(e) => setRenameTitle(e.target.value)}
                  onBlur={() => handleSaveRename(c.id)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveRename(c.id)}
                  className="w-full bg-transparent text-xs text-white focus:outline-none"
                />
              ) : (
                <button
                  onClick={() => setSearchParams({ id: c.id })}
                  className="flex-1 truncate text-left"
                >
                  {c.title}
                </button>
              )}
              <div className="hidden group-hover:flex items-center gap-1 ml-1">
                <button
                  onClick={() => toggleBookmark(c)}
                  title="Save conversation"
                  className={c.isSaved ? "text-cyan-400" : "text-zinc-500 hover:text-white"}
                >
                  <Bookmark className="h-3 w-3" />
                </button>
                <button
                  onClick={() => {
                    setRenamingId(c.id);
                    setRenameTitle(c.title);
                  }}
                  title="Rename"
                  className="text-zinc-500 hover:text-white"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
                <button
                  onClick={() => handleDelete(c.id)}
                  title="Delete"
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Chat Workspace */}
      <div className="flex flex-1 flex-col rounded-2xl border border-white/8 bg-[#0b0d14] min-w-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Badge tone="violet">{selectedProvider.toUpperCase()}</Badge>
            <select
              value={selectedModel}
              onChange={(e) => {
                const found = models.find((m) => m.id === e.target.value);
                if (found) setSelectedModel(found.provider, found.id);
              }}
              className="rounded-lg border border-white/10 bg-[#07080d] px-2.5 py-1 text-xs text-zinc-200 focus:outline-none"
            >
              {(models.length > 0
                ? models
                : [
                    { id: "gemini-3.5-flash-lite", displayName: "Gemini 2.5 Flash", provider: "gemini", configured: false },
                    { id: "gpt-4o-mini", displayName: "GPT-4o mini", provider: "openai", configured: false }
                  ]
              ).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} ({m.provider})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            {activeId && messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  const res = await apiRequest<{ markdown: string }>(
                    `/api/conversations/${activeId}/export`
                  );
                  const blob = new Blob([res.markdown], { type: "text/markdown" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `aether-chat-${activeId}.md`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="h-3.5 w-3.5" /> Export
              </Button>
            )}
            {messages.length > 0 && (
              <Button variant="ghost" size="sm" onClick={handleRegenerate} disabled={streaming}>
                <RefreshCw className="h-3.5 w-3.5" /> Regenerate
              </Button>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
          {messages.length === 0 && !streaming && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="rounded-2xl border border-violet-500/20 bg-violet-500/10 px-4 py-2 text-xs text-violet-300">
                AETHER AI Chat — Streaming Gateway
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">
                How can we build or research today?
              </h2>
              <p className="mt-1 max-w-md text-xs text-zinc-400">
                Attach code, documents, or images. Switch explicitly between Google Gemini and OpenAI models anytime.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "USER" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-3xl rounded-2xl px-4 py-3 text-sm ${
                  m.role === "USER"
                    ? "bg-violet-600/20 border border-violet-500/30 text-zinc-100"
                    : "bg-[#121521] border border-white/8 text-zinc-200 w-full"
                }`}
              >
                {m.role === "ASSISTANT" ? (
                  <MarkdownRenderer content={m.content} />
                ) : (
                  <p className="whitespace-pre-wrap">{m.content}</p>
                )}

                {m.attachments && m.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.attachments.map((att) => (
                      <Badge key={att.id} tone="cyan">
                        {att.filename}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-end gap-2 text-[11px] text-zinc-500">
                  {m.model && <span>{m.model}</span>}
                  {m.role === "USER" && !streaming && (
                    <button
                      onClick={() => {
                        setEditingMsgId(m.id);
                        setInput(m.content);
                      }}
                      className="hover:text-violet-300 flex items-center gap-1"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                  )}
                  <button
                    onClick={() => copyText(m.id, m.content)}
                    className="hover:text-cyan-300 flex items-center gap-1"
                  >
                    {copiedId === m.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedId === m.id ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {streaming && (
            <div className="max-w-3xl rounded-2xl border border-violet-500/25 bg-[#121521] px-4 py-3 text-sm">
              {streamContent ? (
                <MarkdownRenderer content={streamContent} />
              ) : (
                <span className="text-xs text-violet-300 animate-pulse">
                  Streaming response from {selectedModel}...
                </span>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-white/8 p-3 md:p-4">
          {editingMsgId && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-violet-500/10 px-3 py-1 text-xs text-violet-200">
              <span>Editing previous prompt (will regenerate from this point)</span>
              <button onClick={() => setEditingMsgId(null)} className="underline">
                Cancel
              </button>
            </div>
          )}

          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {pendingAttachments.map((a) => (
                <Badge key={a.id} tone="cyan">
                  {a.filename}
                </Badge>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#07080d] p-2.5 focus-within:border-violet-500/60">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileUpload}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
              title="Attach document or image"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Message AETHER AI... (Shift+Enter for new line)"
              className="flex-1 resize-none bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
            />

            {streaming ? (
              <Button variant="danger" size="sm" onClick={() => abortRef.current?.abort()}>
                <Square className="h-3.5 w-3.5" /> Stop
              </Button>
            ) : (
              <Button size="sm" onClick={() => sendMessage()} disabled={!input.trim()}>
                <Send className="h-3.5 w-3.5" /> Send
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
