import type { CSSProperties } from 'react';

interface CharacterImageProps {
  src: string;
  alt: string;
  /** 배경색·둥근 테두리·그림자·애니메이션 등은 부모 div에 적용해 이미지와 계층을 분리합니다. */
  wrapperClassName?: string;
  wrapperStyle?: CSSProperties;
  imgClassName?: string;
}

/**
 * 캐릭터 이미지 공통 래퍼 컴포넌트
 * - 모든 캐릭터 PNG(sejong.png 포함)는 투명 배경(RGBA 알파 채널)을 사용해 부모 배경과 자연스럽게 어우러집니다.
 * - 배경색·둥근 테두리·그림자·애니메이션은 부모 div(wrapperClassName)에 적용해 계층을 분리합니다.
 */
export function CharacterImage({
  src,
  alt,
  wrapperClassName = '',
  wrapperStyle,
  imgClassName = '',
}: CharacterImageProps) {
  return (
    <div
      className={`flex items-center justify-center overflow-hidden ${wrapperClassName}`}
      style={wrapperStyle}
    >
      <img
        src={src}
        alt={alt}
        className={`h-full w-full object-contain ${imgClassName}`}
      />
    </div>
  );
}
