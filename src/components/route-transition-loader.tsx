"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { SiteLoader } from "@/components/site-loader";

const START_EVENT = "gabojago:route-loading";
const ROUTE_LOADING_ATTRIBUTE = "data-route-loading";
const LOADER_LIFETIME = 850 + 360;

function isExploreDetailPath(pathname: string) {
  return /^\/explore\/[^/]+\/?$/.test(pathname);
}

export function RouteTransitionLoader() {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let hideTimer: number | undefined;
    const start = () => {
      if (document.documentElement.hasAttribute(ROUTE_LOADING_ATTRIBUTE)) return;
      window.clearTimeout(hideTimer);
      document.documentElement.setAttribute(ROUTE_LOADING_ATTRIBUTE, "true");
      setVisible(true);
      hideTimer = window.setTimeout(() => {
        document.documentElement.removeAttribute(ROUTE_LOADING_ATTRIBUTE);
        setVisible(false);
      }, LOADER_LIFETIME);
    };

    window.addEventListener(START_EVENT, start);

    return () => {
      window.removeEventListener(START_EVENT, start);
      window.clearTimeout(hideTimer);
      document.documentElement.removeAttribute(ROUTE_LOADING_ATTRIBUTE);
    };
  }, []);

  useEffect(() => {
    previousPathname.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const handlePopState = () => {
      const from = previousPathname.current;
      const to = window.location.pathname;
      if (isExploreDetailPath(from) && to === "/") startRouteTransition();
      previousPathname.current = to;
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  if (!visible) return null;

  return (
    <SiteLoader
      className="route-transition-loader"
      label="가보자GO 페이지를 불러오는 중"
    />
  );
}

export function startRouteTransition() {
  window.dispatchEvent(new Event(START_EVENT));
}
