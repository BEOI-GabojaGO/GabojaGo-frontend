"use client";

import { useEffect } from "react";

const INTRO_SELECTOR = [
  ".site-header",
  ".hero-slides",
  ".hero-shade",
  ".hero-title-group h1",
  ".hero-title-group > p",
  ".hero-content .primary-button",
  ".collection .section-heading",
  ".collection .card",
  ".footer-inner",
].join(",");
const SCROLL_POSITION_PREFIX = "gabojago.explore.scroll:";

function getSavedScrollPosition() {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!navigation || (navigation.type !== "reload" && navigation.type !== "back_forward")) return null;

  try {
    const value = Number(sessionStorage.getItem(`${SCROLL_POSITION_PREFIX}${location.pathname}`));
    return Number.isFinite(value) && value > 1 ? value : null;
  } catch {
    return null;
  }
}

function saveScrollPosition() {
  try {
    sessionStorage.setItem(`${SCROLL_POSITION_PREFIX}${location.pathname}`, String(Math.max(0, window.scrollY)));
  } catch {
    // 저장소를 사용할 수 없는 환경에서는 브라우저 기본 동작에 맡긴다.
  }
}

/** 새로고침으로 복원된 화면 기준으로 이미 지난 콘텐츠와 등장할 콘텐츠를 나눈다. */
function prepareRestoredScrollItems(page: HTMLElement, prepared: WeakSet<HTMLElement>) {
  if (window.scrollY <= 1) return;

  let delay = 0;
  page.querySelectorAll<HTMLElement>(INTRO_SELECTOR).forEach((element) => {
    if (prepared.has(element)) return;

    const rect = element.getBoundingClientRect();
    const isFixed = getComputedStyle(element).position === "fixed";
    const isPast = isFixed || rect.bottom <= 0;

    if (isPast) {
      element.classList.add("intro-skip");
    } else {
      element.style.setProperty("--explore-intro-delay", `${delay}ms`);
      delay += 60;
    }

    prepared.add(element);
  });
}

/**
 * 둘러보기 상세페이지의 콘텐츠 등장 시작 시점을 조정한다.
 * 전역 SiteLoader가 사라지는 시점과 맞춰 CSS 시차 애니메이션을 시작하며,
 * 데이터 로딩이나 API 응답 구조에는 관여하지 않는다.
 */
export function ExplorePageIntro() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".explore-page");
    if (!page) return;

    const prepared = new WeakSet<HTMLElement>();
    const savedScrollY = getSavedScrollPosition();
    const previousScrollRestoration = window.history.scrollRestoration;
    let scrollRestored = savedScrollY === null;
    if (savedScrollY !== null) window.history.scrollRestoration = "manual";

    const restoreScrollPosition = () => {
      if (savedScrollY === null || scrollRestored) return scrollRestored;

      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, Math.min(savedScrollY, maxScrollY));
      scrollRestored = maxScrollY >= savedScrollY - 1;
      return scrollRestored;
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loader =
      document.querySelector<HTMLElement>(".route-transition-loader.site-loader") ??
      document.querySelector<HTMLElement>(".site-loader");
    const loaderIsVisible =
      document.documentElement.hasAttribute("data-route-loading") ||
      Boolean(loader && getComputedStyle(loader).visibility !== "hidden");
    // 퍼블리싱은 로더가 사라지기 시작하는 시점(850ms)에 콘텐츠 등장도 함께 시작한다.
    // 로더의 360ms 페이드아웃과 콘텐츠별 페이드인이 겹쳐 자연스럽게 보이도록 맞춘다.
    const loaderDuration = reducedMotion ? 180 : 850;
    const timer = window.setTimeout(
      () => {
        restoreScrollPosition();
        prepareRestoredScrollItems(page, prepared);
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
    const observer = new MutationObserver(() => {
      restoreScrollPosition();
      prepareRestoredScrollItems(page, prepared);
    });
    observer.observe(page.querySelector(".collections") ?? page, { childList: true, subtree: true });
    const restoreFrame = window.requestAnimationFrame(() => {
      restoreScrollPosition();
      prepareRestoredScrollItems(page, prepared);
    });
    window.addEventListener("pagehide", saveScrollPosition);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(heroTimer);
      window.cancelAnimationFrame(restoreFrame);
      window.removeEventListener("pagehide", saveScrollPosition);
      if (savedScrollY !== null) window.history.scrollRestoration = previousScrollRestoration;
      observer.disconnect();
      page.classList.remove("intro-pending", "intro-revealing", "intro-hero-revealing");
    };
  }, []);

  return null;
}
