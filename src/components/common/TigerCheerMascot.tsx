import { CharacterImage } from './CharacterImage';

interface TigerCheerMascotProps {
  message: string;
}

/**
 * 실시간 연습 및 가상 악기 화면 우측 하단에서 응원하는 아기 호랑이 마스코트.
 */
export function TigerCheerMascot({ message }: TigerCheerMascotProps) {
  return (
    <div className="pointer-events-none fixed right-24 bottom-24 z-40 hidden items-end gap-2 sm:flex">
      <span className="rounded-2xl border border-amber-200 bg-white/95 px-3 py-1.5 text-xs font-extrabold text-amber-900 shadow-md">
        {message}
      </span>
      <CharacterImage
        src="/tiger.png"
        alt="응원하는 아기 호랑이 마스코트"
        wrapperClassName="h-20 w-20 drop-shadow-md animate-bounce"
        wrapperStyle={{ animationDuration: '2.4s' }}
      />
    </div>
  );
}
