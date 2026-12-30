import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Send,
  Languages,
  BookOpen,
  FileSpreadsheet,
  Check,
  Bot,
  User,
} from 'lucide-react';
import { DocumentState } from '../types/pdf';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  docState: DocumentState;
  activePage: number;
  onOpenExcelExport: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  docState,
  activePage,
  onOpenExcelExport,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'summarize' | 'translate'>('chat');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'assistant',
      text: `Hello! I'm your PDF Lover AI assistant. I can answer questions about "${docState.fileName}", explain complex clauses, or extract key figures. What would you like to know?`,
      timestamp: 'Just now',
    },
  ]);
  const [questionInput, setQuestionInput] = useState('');
  const [isLoadingChat, setIsLoadingChat] = useState(false);

  // Summary state
  const [summaryText, setSummaryText] = useState('');
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);

  // Translation state
  const [targetLang, setTargetLang] = useState('Spanish');
  const [translatedContent, setTranslatedContent] = useState('');
  const [isLoadingTranslate, setIsLoadingTranslate] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  if (!isOpen) return null;

  // Full document text or active page text
  const currentContext =
    docState.fullTextByPage[activePage] ||
    Object.values(docState.fullTextByPage).join('\n\n') ||
    '';

  const handleSendQuestion = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!questionInput.trim() || isLoadingChat) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: 'user',
      text: questionInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    const q = questionInput.trim();
    setQuestionInput('');
    setIsLoadingChat(true);

    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          contextText: currentContext,
          pageNumber: activePage,
        }),
      });

      const data = await res.json();
      const assistantMsg: ChatMessage = {
        id: String(Date.now() + 1),
        sender: 'assistant',
        text: data.reply || data.error || 'No response returned from model.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: 'assistant',
          text: `Error connecting to AI service: ${err.message}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoadingChat(false);
    }
  };

  const handleSummarize = async () => {
    setIsLoadingSummary(true);
    try {
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contextText: currentContext }),
      });
      const data = await res.json();
      setSummaryText(data.summary || data.error || 'Unable to generate summary.');
    } catch (err: any) {
      setSummaryText(`Failed to summarize: ${err.message}`);
    } finally {
      setIsLoadingSummary(false);
    }
  };

  const handleTranslate = async () => {
    setIsLoadingTranslate(true);
    try {
      const pageText = docState.fullTextByPage[activePage] || currentContext;
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: pageText,
          targetLanguage: targetLang,
        }),
      });
      const data = await res.json();
      setTranslatedContent(data.translatedText || data.error || '');
    } catch (err: any) {
      setTranslatedContent(`Failed to translate: ${err.message}`);
    } finally {
      setIsLoadingTranslate(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                PDF Lover AI Assistant
              </h2>
              <p className="text-xs text-slate-500">
                Ground answers & summaries directly in "{docState.fileName}"
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Navigation */}
        <div className="flex items-center gap-1 p-2 mx-6 mt-3 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-all ${
              activeTab === 'chat'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            Ask Document
          </button>
          <button
            onClick={() => setActiveTab('summarize')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-all ${
              activeTab === 'summarize'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Summarize
          </button>
          <button
            onClick={() => setActiveTab('translate')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-all ${
              activeTab === 'translate'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            Translate
          </button>
        </div>

        {/* Content */}
        <div className="p-6 flex-1 overflow-y-auto">
          {/* TAB: CHAT */}
          {activeTab === 'chat' && (
            <div className="flex flex-col h-full space-y-4">
              <div className="flex-1 space-y-3 overflow-y-auto max-h-[350px] pr-2">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex gap-3 text-xs ${
                      m.sender === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {m.sender === 'assistant' && (
                      <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] p-3 rounded-xl leading-relaxed ${
                        m.sender === 'user'
                          ? 'bg-blue-600 text-white rounded-br-none'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none whitespace-pre-wrap'
                      }`}
                    >
                      {m.text}
                      <span
                        className={`block text-[10px] mt-1 ${
                          m.sender === 'user' ? 'text-blue-100 text-right' : 'text-slate-400'
                        }`}
                      >
                        {m.timestamp}
                      </span>
                    </div>
                    {m.sender === 'user' && (
                      <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))}
                {isLoadingChat && (
                  <div className="flex items-center gap-2 text-xs text-slate-400 p-2">
                    <Sparkles className="w-3.5 h-3.5 animate-spin text-blue-500" />
                    Analyzing document context...
                  </div>
                )}
              </div>

              {/* Suggestions */}
              <div className="flex flex-wrap gap-1.5 pt-2">
                {[
                  'What is the total balance or cost in this PDF?',
                  'Summarize key obligations & dates',
                  'Are there any liability limitations?',
                ].map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setQuestionInput(s);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Input Form */}
              <form onSubmit={handleSendQuestion} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="Ask any question about this PDF..."
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={!questionInput.trim() || isLoadingChat}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 transition-colors flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Ask
                </button>
              </form>
            </div>
          )}

          {/* TAB: SUMMARIZE */}
          {activeTab === 'summarize' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Executive Document Synthesis
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Extracts core purpose, numerical facts, and actionable items
                  </p>
                </div>
                <button
                  onClick={handleSummarize}
                  disabled={isLoadingSummary}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isLoadingSummary ? 'Generating...' : 'Generate Summary'}
                </button>
              </div>

              {summaryText ? (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                  {summaryText}
                </div>
              ) : (
                <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <BookOpen className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500">
                    Click "Generate Summary" to produce an executive brief of this PDF.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB: TRANSLATE */}
          {activeTab === 'translate' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Language:
                </label>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none"
                >
                  {['Spanish', 'French', 'German', 'Italian', 'Japanese', 'Chinese (Simplified)', 'Arabic', 'Urdu', 'Hindi', 'Portuguese', 'Dutch'].map((lang) => (
                    <option key={lang} value={lang}>{lang}</option>
                  ))}
                </select>
                <button
                  onClick={handleTranslate}
                  disabled={isLoadingTranslate}
                  className="flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 ml-auto"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {isLoadingTranslate ? 'Translating...' : `Translate Page ${activePage}`}
                </button>
              </div>

              {translatedContent ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-end">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(translatedContent);
                        setCopySuccess(true);
                        setTimeout(() => setCopySuccess(false), 2000);
                      }}
                      className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                    >
                      {copySuccess ? <Check className="w-3.5 h-3.5" /> : null}
                      {copySuccess ? 'Copied!' : 'Copy Translation'}
                    </button>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                    {translatedContent}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <Languages className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500">
                    Translate Page {activePage} text into {targetLang} with one click.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div className="flex items-center justify-between px-6 py-3 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => {
              onClose();
              onOpenExcelExport();
            }}
            className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Switch to Excel Table Exporter
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
