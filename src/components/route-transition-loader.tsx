"use client";

import { useEffect, useState } from "react";
import { SiteLoader } from "@/components/site-loader";

const START_EVENT = "gabojago:route-loading";
const ROUTE_LOADING_ATTRIBUTE = "data-route-loading";
const LOADER_LIFETIME = 850 + 360;

export function RouteTransitionLoader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let hideTimer: number | undefined;
    const start = () => {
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

  if (!visible) return null;

  return (
    <SiteLoader
      className="route-transition-loader"
      label="가보자GO 페이지를 불러오는 중"
    />
  );
}

export function startRouteTransition() {
  document.documentElement.setAttribute(ROUTE_LOADING_ATTRIBUTE, "true");
  window.dispatchEvent(new Event(START_EVENT));
}
