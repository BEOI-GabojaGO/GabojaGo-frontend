"use client";

import { useEffect } from "react";

/**
 * 둘러보기 상세페이지의 콘텐츠 등장 시작 시점을 조정한다.
 * 전역 SiteLoader가 사라지는 시점과 맞춰 CSS 시차 애니메이션을 시작하며,
 * 데이터 로딩이나 API 응답 구조에는 관여하지 않는다.
 */
export function ExplorePageIntro() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".explore-page");
    if (!page) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loader = document.querySelector<HTMLElement>(".site-loader");
    const loaderIsVisible = loader && getComputedStyle(loader).visibility !== "hidden";
    // 퍼블리싱은 로더가 사라지기 시작하는 시점(850ms)에 콘텐츠 등장도 함께 시작한다.
    // 로더의 360ms 페이드아웃과 콘텐츠별 페이드인이 겹쳐 자연스럽게 보이도록 맞춘다.
    const loaderDuration = reducedMotion ? 180 : 850;
    const timer = window.setTimeout(
      () => {
        page.classList.add("intro-revealing", "intro-hero-revealing");
        page.classList.remove("intro-pending");
        page.style.removeProperty("visibility");
      },
      loaderIsVisible ? loaderDuration : 0,
    );
    const heroTimer = window.setTimeout(
      () => page.classList.remove("intro-hero-revealing"),
      (loaderIsVisible ? loaderDuration : 0) + 900,
    );

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(heroTimer);
      page.classList.remove("intro-pending", "intro-revealing", "intro-hero-revealing");
    };
  }, []);

  return null;
}
