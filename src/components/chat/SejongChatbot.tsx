import { useEffect, useRef, useState } from 'react';
import { KeyRound, Send, X } from 'lucide-react';
import { sejongChatService } from '../../services/sejongChatService';
import type { ChatMessage } from '../../types/chat';
import { CharacterImage } from '../common/CharacterImage';

const QUICK_PROMPTS = [
  '중(仲) 운지법 알려줘',
  '단소 소리가 잘 안 나요',
  '단소 율명(중·임·무·황·태)이 뭔가요?',
] as const;

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    content:
      '반갑소! 나는 그대의 단소 공부를 돕는 세종이오. 운지법이나 율명, 소리 내는 법이 궁금하다면 무엇이든 물어보시오.',
    createdAt: Date.now(),
  },
];

/**
 * 전체 레이아웃 우측 하단(fixed bottom-5 right-5, z-50)에 고정되는
 * 세종대왕 AI 챗봇 플로팅 팝업 위젯.
 */
export function SejongChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [openAiApiKey, setOpenAiApiKey] = useState('');

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const sendUserMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputValue('');
    setIsLoading(true);

    try {
      const replyText = await sejongChatService.sendMessage(nextMessages, {
        apiKey: openAiApiKey || undefined,
      });

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: replyText,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : '답변을 불러오지 못했습니다.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `미안하오, 잠시 문제가 생겼소: ${errMsg}`,
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed right-5 bottom-5 z-50 flex flex-col items-end">
      {/* 버튼 위쪽으로 부드럽게 나타나는 직사각형 팝업 대화창 */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="세종대왕 단소 도우미 채팅"
          className="mb-3 flex h-[450px] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border-2 border-amber-200 bg-hanji shadow-lg animate-fade-in-up sm:w-96"
        >
          {/* 상단 헤더 (우측 상단 X 닫기 버튼 포함) */}
          <div className="flex items-center justify-between border-b border-amber-200/80 bg-gradient-to-r from-amber-100 via-rose-100/90 to-amber-100 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-white p-0.5 shadow-xs">
                <CharacterImage
                  src="/sejong.png"
                  alt="세종대왕"
                  wrapperClassName="h-9 w-9"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-extrabold text-stone-900">
                    세종대왕 AI 스승
                  </h2>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {openAiApiKey.trim() ? 'OpenAI 연결됨' : '단소 도우미'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-600">
                  정간보 · 운지 · 호흡 질의응답
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                title="OpenAI API 설정"
                onClick={() => setShowApiConfig((prev) => !prev)}
                className="rounded-lg p-1.5 text-stone-600 transition-colors hover:bg-white/70 hover:text-stone-900"
              >
                <KeyRound className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="채팅창 닫기"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-stone-600 transition-colors hover:bg-white/70 hover:text-stone-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* OpenAI API Key 입력 서랍 (선택 사항) */}
          {showApiConfig && (
            <div className="border-b border-amber-200/70 bg-amber-50/80 px-3.5 py-2.5 text-xs">
              <label className="block font-semibold text-stone-700">
                OpenAI API Key (선택 · 메모리 내에만 유지)
              </label>
              <input
                type="password"
                value={openAiApiKey}
                onChange={(e) => setOpenAiApiKey(e.target.value)}
                placeholder="sk-... 입력 시 OpenAI API로 답변"
                className="mt-1.5 w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-400"
              />
            </div>
          )}

          {/* 메시지 목록 (옅은 한지 & 파스텔 톤 배경) */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-hanji via-amber-50/35 to-rose-50/35 p-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                      isUser
                        ? 'rounded-br-xs bg-emerald-500 font-medium text-white'
                        : 'rounded-bl-xs border border-amber-200/80 bg-white/95 text-stone-800'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-xs border border-amber-200/80 bg-white/95 px-3.5 py-2 text-xs text-stone-500">
                  세종대왕께서 생각을 가다듬고 계시오...
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* 추천 질문 칩 */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-amber-100 bg-white/90 px-3 py-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendUserMessage(prompt)}
                className="shrink-0 rounded-full border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* 입력 폼 */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendUserMessage(inputValue);
            }}
            className="flex items-center gap-2 border-t border-amber-200/70 bg-white p-2.5"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="세종대왕께 단소 질문하기..."
              className="flex-1 rounded-xl border border-amber-200 bg-hanji/60 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="메시지 전송"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* 동그란 플로팅 토글 버튼 + 말풍선 툴팁 */}
      <div className="relative flex items-center gap-2.5">
        {!isOpen && (
          <div className="pointer-events-none relative rounded-2xl border border-amber-300 bg-white/95 px-3 py-1.5 text-xs font-extrabold text-amber-900 shadow-md animate-float-slow">
            <span>궁금한 것이 있느냐?</span>
            <span
              aria-hidden="true"
              className="absolute top-1/2 -right-1.5 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-t border-r border-amber-300 bg-white"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? '세종대왕 챗봇 닫기' : '세종대왕 챗봇 열기'}
          className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-br from-amber-100 via-rose-50 to-amber-200 p-1.5 shadow-lg transition-transform hover:scale-105 active:scale-95 animate-float-slow"
        >
          <CharacterImage
            src="/sejong.png"
            alt="세종대왕 챗봇"
            wrapperClassName="h-full w-full drop-shadow-xs"
          />
        </button>
      </div>
    </div>
  );
}
