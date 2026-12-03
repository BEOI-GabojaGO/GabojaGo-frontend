"use client";

import { useEffect } from "react";

const SCROLL_POSITION_KEY = "gabojago.main.scroll";

function getSavedScrollPosition() {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!navigation || (navigation.type !== "reload" && navigation.type !== "back_forward")) return null;

  try {
    const value = Number(sessionStorage.getItem(SCROLL_POSITION_KEY));
    return Number.isFinite(value) && value > 1 ? value : null;
  } catch {
    return null;
  }
}

function saveScrollPosition() {
  try {
    sessionStorage.setItem(SCROLL_POSITION_KEY, String(Math.max(0, window.scrollY)));
  } catch {
    // 저장소를 사용할 수 없는 환경에서는 브라우저 기본 동작에 맡긴다.
  }
}

/** 메인페이지 새로고침·뒤로가기 시 마지막 세로 스크롤 위치를 복원한다. */
export function MainScrollRestoration() {
  useEffect(() => {
    const savedScrollY = getSavedScrollPosition();
    const previousScrollRestoration = window.history.scrollRestoration;
    let scrollRestored = savedScrollY === null;

    if (savedScrollY !== null) window.history.scrollRestoration = "manual";

    const restoreScrollPosition = () => {
      if (savedScrollY === null || scrollRestored) return;

      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, Math.min(savedScrollY, maxScrollY));
      scrollRestored = maxScrollY >= savedScrollY - 1;
    };

    const restoreFrame = window.requestAnimationFrame(restoreScrollPosition);
    window.addEventListener("pagehide", saveScrollPosition);

    return () => {
      window.cancelAnimationFrame(restoreFrame);
      window.removeEventListener("pagehide", saveScrollPosition);
      if (savedScrollY !== null) window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);

  return null;
}
