"use client";

/* eslint-disable @next/next/no-img-element -- 디자인 원본 아이콘과 SerpApi 항공사 로고를 그대로 쓴다. */
import { FLAGS } from "@/lib/flags";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { SearchEditDrawer } from "@/components/flight/search-edit-drawer";
import { SiteLoader } from "@/components/site-loader";
import { cityName, placeName, placeShortName, TRAVEL_CLASS_OPTIONS } from "@/components/flight/search-condition-fields";
import { prefersReducedMotion } from "@/components/main/main-ui";
import { loginHref } from "@/lib/auth-client";
import { formatMinutes, postJson, requestJson } from "@/lib/flight-client";
import type {
  FlightOption,
  FlightWishlistItem,
  FlightWishlistRequest,
  LocationOption,
  OneWaySearchRequest,
  SelectedLocations,
} from "@/lib/flight-types";

// 항공권 목록 시안(가보자GO (1)/가보자GO-항공권 목록) 조각. 스타일은 src/app/flights/flights.css.

type Leg = "outbound" | "inbound";
type Sort = "default" | "price" | "price-desc" | "depart" | "duration";

const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: "default", label: "추천순" },
  { value: "price", label: "낮은 가격순" },
  { value: "price-desc", label: "높은 가격순" },
  { value: "depart", label: "출발 시간순" },
  { value: "duration", label: "소요 시간순" },
];

const TIME_SLOTS = [0, 4, 8, 12, 16, 20].map((start) => ({
  start,
  label: `${String(start).padStart(2, "0")}시 - ${String(start + 4).padStart(2, "0")}시`,
}));
/** 데스크톱 사이드바에서 숨기는 칸(1111 시안 departTimeOptions·returnTimeOptions): 가는편 20–24시, 오는편 00–04시. 시트는 6칸 모두. */
const SIDEBAR_HIDDEN: Record<Leg, number> = { outbound: 20, inbound: 0 };

export { FLAGS };
/** 국기 파일 이름 → CSS 클래스(flag-korea 등). */
export const flagClass = (file: string) => file.replace(/\.\w+$/, "");

const departHour = (option: FlightOption) => {
  const time = option.segments[0]?.departure?.localTime;
  return time ? Number(time.slice(11, 13)) : null;
};

export const airlinesOf = (option: FlightOption) =>
  [...new Set(option.segments.map((segment) => segment.airline).filter((name): name is string => !!name))];

/** 검색 요청에서 위시리스트가 저장하는 인원·좌석 등급만 고른다. */
export function passengersOf(request: OneWaySearchRequest) {
  const { adults, children, infantsInSeat, infantsOnLap, travelClass } = request;
  return { adults, children, infantsInSeat, infantsOnLap, travelClass };
}

/* ---------- 필터·정렬 ---------- */

type FilterState = {
  /** 고른 항공사. 비어 있으면 전체(시안: 아무것도 체크하지 않은 상태가 기본). */
  airlines: string[];
  /** 고른 시간대 시작 시각. 비어 있으면 전체. */
  times: Record<Leg, number[]>;
};

const EMPTY_FILTER: FilterState = { airlines: [], times: { outbound: [], inbound: [] } };

/** 받은 목록을 브라우저에서 거르고 정렬한다. 다시 검색하지 않는다(SerpApi 쿼터). */
export function useFlightFilter() {
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);
  const [sort, setSort] = useState<Sort>("default");

  function apply(list: FlightOption[], leg: Leg) {
    const times = filter.times[leg];
    const filtered = list.filter((option) => {
      if (filter.airlines.length && !airlinesOf(option).some((name) => filter.airlines.includes(name))) return false;
      const hour = departHour(option);
      return !times.length || hour === null || times.some((start) => hour >= start && hour < start + 4);
    });
    if (sort === "default") return filtered;

    const key = (option: FlightOption) =>
      sort === "price" || sort === "price-desc"
        ? option.price
        : sort === "duration"
          ? option.totalDurationMinutes
          : option.segments[0]?.departure?.localTime;
    const direction = sort === "price-desc" ? -1 : 1;
    // 값이 없는 항목은 정렬 방향과 관계없이 뒤로 보낸다.
    return filtered.toSorted((a, b) => {
      const x = key(a);
      const y = key(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (x < y ? -1 : x > y ? 1 : 0) * direction;
    });
  }

  return { filter, setFilter, reset: () => setFilter(EMPTY_FILTER), sort, setSort, apply };
}

type FlightFilter = ReturnType<typeof useFlightFilter>;

/** 체크 애니메이션(1105 시안 filter-animating·filter-unchecking). 끝나면 클래스를 지운다. React는 이 input의 class를 다루지 않는다. */
function playCheck(inputs: Iterable<HTMLInputElement>, checked: boolean, batch = false) {
  for (const input of inputs) {
    input.classList.remove("filter-animating", "filter-unchecking", "filter-batch");
    void input.offsetWidth;
    input.classList.add(checked ? "filter-animating" : "filter-unchecking", ...(batch ? ["filter-batch"] : []));
    setTimeout(() => input.classList.remove("filter-animating", "filter-unchecking", "filter-batch"), 700);
  }
}

/** 이 편의 로고(편 전체 → 첫 구간). */
const logoOf = (option: FlightOption) => option.airlineLogo ?? option.segments[0]?.airlineLogo ?? null;

/** 카드마다 차례 지연(60ms 간격)을 CSS 변수로 단다. 10장을 넘어도 이어진다(11/23 시안 --flight-card-stagger). */
function staggerCards(root: Element) {
  const list = root.matches(".flight-list") ? root : root.querySelector(".flight-list");
  list?.querySelectorAll<HTMLElement>(":scope > .flight-card").forEach((card, index) => card.style.setProperty("--flight-card-stagger", `${index * 60}ms`));
}

function FilterGroups({
  value,
  onChange,
  airlines,
  legs,
  idPrefix,
  options = [],
  panel = false, onScroll }: {
  value: FilterState;
  onChange: (next: FilterState) => void;
  airlines: string[];
  legs: Leg[];
  idPrefix: string;
  /** 지금 고르는 편의 목록(거르기 전). 패널의 항공사 로고·편 수에 쓴다. */
  options?: FlightOption[];
  /** 태블릿·모바일 필터 시트. 항공사 줄에 로고와 편 수를 붙인다(시안 filter-airline-row). */
  panel?: boolean;
  /** 시트 목록 스크롤(적용 버튼 숨김). */
  onScroll?: () => void;
}) {
  const toggleAirline = (name: string) =>
    onChange({
      ...value,
      airlines: value.airlines.includes(name) ? value.airlines.filter((item) => item !== name) : [...value.airlines, name],
    });
  const toggleTime = (leg: Leg, start: number) => {
    const current = value.times[leg];
    const next = current.includes(start) ? current.filter((item) => item !== start) : [...current, start];
    onChange({ ...value, times: { ...value.times, [leg]: next } });
  };
  const animate = (event: { currentTarget: HTMLInputElement }) => playCheck([event.currentTarget], event.currentTarget.checked);

  // 사이드바는 5칸만 보인다. 시트에서 고른 숨은 칸은 적용 중일 때만 사이드바에 남겨 풀 수 있게 한다.
  const slotsOf = (leg: Leg) => (panel ? TIME_SLOTS : TIME_SLOTS.filter(({ start }) => start !== SIDEBAR_HIDDEN[leg] || value.times[leg].includes(start)));
  // 모두 선택 ↔ 모두 해제. 전부 체크한 상태와 아무것도 안 고른 상태는 결과가 같다(둘 다 전체).
  const allAirlines = airlines.length > 0 && airlines.every((name) => value.airlines.includes(name));
  const allTimes = (leg: Leg) => slotsOf(leg).every(({ start }) => value.times[leg].includes(start));
  const selectAll = (group: "airline" | Leg, section: HTMLElement | null) => {
    const on = group === "airline" ? !allAirlines : !allTimes(group);
    if (group === "airline") onChange({ ...value, airlines: on ? [...airlines] : [] });
    else onChange({ ...value, times: { ...value.times, [group]: on ? slotsOf(group).map(({ start }) => start) : [] } });
    if (section) playCheck(section.querySelectorAll("input"), on, true);
  };
  // 데스크톱 사이드바는 처음 열 때 항목이 차례로 나타난다(11/23 시안 --desktop-filter-item-delay). 시트는 쓰지 않는다.
  const delay = (ms: number) => (panel ? undefined : ({ "--desktop-filter-item-delay": `${ms}ms` } as CSSProperties));
  const title = (heading: ReactNode, group: "airline" | Leg, all: boolean, ms: number) => (
    <div className="filter-group-title" style={delay(ms)}>
      <h3>{heading}</h3>
      <button
        className="filter-select-all"
        type="button"
        disabled={group === "airline" && airlines.length === 0}
        onClick={(event) => selectAll(group, event.currentTarget.closest("section"))}
      >
        {all ? "모두 해제" : "모두 선택"}
      </button>
    </div>
  );
  // 지금 시간 필터를 적용했을 때 항공사별 편 수와 로고.
  const legOf = legs[0] ?? "outbound";
  const inTime = (option: FlightOption) => {
    const times = value.times[legOf];
    const hour = departHour(option);
    return !times.length || hour === null || times.some((start) => hour >= start && hour < start + 4);
  };
  const countOf = (name: string) => options.filter((option) => airlinesOf(option).includes(name) && inTime(option)).length;
  const logoFor = (name: string) => {
    const option = options.find((item) => airlinesOf(item).length === 1 && airlinesOf(item)[0] === name);
    return option ? logoOf(option) : null;
  };

  return (
    <div className="filter-groups" onScroll={onScroll}>
      <section className="filter-group">
        {title("항공사", "airline", allAirlines, 300)}
        <div className="check-list">
          {airlines.length === 0 && <p className="filter-empty">항공사 정보가 없습니다.</p>}
          {airlines.map((name, index) => {
            const count = panel ? countOf(name) : 0;
            const logo = panel ? logoFor(name) : null;
            return (
              <label className={`check-row${panel ? " filter-airline-row" : ""}`} key={name} htmlFor={`${idPrefix}-airline-${name}`} style={delay(360 + index * 40)}>
                <input
                  id={`${idPrefix}-airline-${name}`}
                  type="checkbox"
                  checked={value.airlines.includes(name)}
                  onChange={(event) => {
                    animate(event);
                    toggleAirline(name);
                  }}
                />
                {panel ? (
                  <span className="filter-airline-content">
                    {logo && (
                      <span className="filter-airline-logo" aria-hidden="true">
                        <img src={logo} alt="" />
                      </span>
                    )}
                    <span className="filter-airline-name">{name}</span>
                    {count > 0 && <em>{count}개</em>}
                  </span>
                ) : (
                  <span>{name}</span>
                )}
              </label>
            );
          })}
        </div>
      </section>
      {legs.map((leg) => (
        <section className="filter-group" key={leg}>
          {title(
            <>
              <span className="filter-heading-first">{leg === "outbound" ? "가는편" : "오는편"}</span>{" "}
              <span className="filter-heading-second">출발 시간</span>
            </>,
            leg,
            allTimes(leg),
            760,
          )}
          <div className="check-list">
            {slotsOf(leg).map(({ start, label }, index) => (
              <label className="check-row" key={start} htmlFor={`${idPrefix}-${leg}-${start}`} style={delay(820 + index * 40)}>
                <input
                  id={`${idPrefix}-${leg}-${start}`}
                  type="checkbox"
                  checked={value.times[leg].includes(start)}
                  onChange={(event) => {
                    animate(event);
                    toggleTime(leg, start);
                  }}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** 시안 정렬 메뉴(버튼 + 목록). 바깥을 누르거나 포커스가 빠지거나 Esc를 누르면 닫는다. 예약하기 화면도 쓴다. */
export function SortMenu<T extends string>({
  options,
  value,
  onChange,
  className = "",
  disabled = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [triggerPressed, setTriggerPressed] = useState(false);
  const [pressedOption, setPressedOption] = useState<T | null>(null);
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionPointer = useRef({ active: false, cancelled: false });
  const current = options.find((option) => option.value === value) ?? options[0];

  function chooseOption(next: T) {
    onChange(next);
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !control.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  return (
    <div
      ref={control}
      className={`sort-control ${className}${open ? " is-open" : ""}${triggerPressed ? " is-pressed" : ""}`}
      data-sort-menu
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        className="sort-trigger"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`정렬 기준: ${current.label}`}
        disabled={disabled}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          setTriggerPressed(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={() => setTriggerPressed(false)}
        onPointerCancel={() => setTriggerPressed(false)}
        onLostPointerCapture={() => setTriggerPressed(false)}
        onClick={() => setOpen(!open)}
      >
        <span className="sort-label">{current.label}</span>
        <img src="/flight/dropdown.svg" alt="" />
      </button>
      <div className="sort-menu" role="listbox" aria-label="정렬 기준" aria-hidden={!open}>
        {options.map((option) => (
          <button
            key={option.value}
            className={`sort-option${option.value === value ? " is-active" : ""}${pressedOption === option.value ? " is-pressed" : ""}`}
            type="button"
            role="option"
            aria-selected={option.value === value}
            tabIndex={open ? 0 : -1}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              optionPointer.current = { active: true, cancelled: false };
              setPressedOption(option.value);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!optionPointer.current.active) return;
              const rect = event.currentTarget.getBoundingClientRect();
              if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) return;
              optionPointer.current.cancelled = true;
              setPressedOption(null);
            }}
            onPointerUp={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) optionPointer.current.cancelled = true;
              setPressedOption(null);
            }}
            onPointerCancel={() => {
              optionPointer.current.cancelled = true;
              setPressedOption(null);
            }}
            onLostPointerCapture={() => setPressedOption(null)}
            onClick={() => {
              const { active, cancelled } = optionPointer.current;
              optionPointer.current = { active: false, cancelled: false };
              if (active && cancelled) return;
              if (!active) {
                setPressedOption(option.value);
                window.setTimeout(() => {
                  setPressedOption(null);
                  chooseOption(option.value);
                }, 120);
                return;
              }
              chooseOption(option.value);
            }}
          >
            <span className="sort-option-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type SheetDrag = {
  pointerId: number;
  startY: number;
  startHeight: number;
  startExpanded: boolean;
  startMiddle: boolean;
  fromHeaderControl: boolean;
  moved: boolean;
  latestY: number;
  lastY: number;
  lastTime: number;
  velocityY: number;
};

/**
 * 899px 이하 필터 시트 끌기(11/23 시안 startFilterDrag~finishFilterDrag 값 그대로).
 * 손잡이·제목 줄을 끌면 높이가 바뀌고, 놓으면 전체 높이(모서리 0)·처음 높이·중간 높이(화면 40%) 중 하나로 맞추거나 닫는다.
 * 높이·아래 밀림·모서리는 CSS 변수(--filter-drag-height·offset·radius)로 넘기고 상태는 클래스(is-dragging·is-drag-snap·is-drag-expanded·is-drag-middle)다.
 */
function useSheetDrag(panelRef: RefObject<HTMLDivElement | null>, closeRef: RefObject<() => void>) {
  useEffect(() => {
    const panel = panelRef.current;
    const handle = panel?.querySelector<HTMLElement>(".filter-drag-handle");
    if (!panel || !handle) return;
    let collapsed = panel.getBoundingClientRect().height;
    let drag: SheetDrag | null = null;
    let frame = 0;
    let snapTimer = 0;
    const MIN = 220;
    const enabled = () => matchMedia("(max-width: 899px)").matches;
    const viewport = () => Math.max(MIN, Math.round(window.innerHeight));
    const maxHeight = () => Math.max(collapsed, window.innerHeight);
    const middleHeight = () => {
      const base = collapsed || window.innerHeight;
      return Math.max(MIN, Math.min(base, Math.round(window.innerHeight * 0.4), Math.round(base * 0.6)) - 20);
    };
    // 전체 높이로 72% 넘게 올라간 뒤부터 위 모서리를 34px → 0으로 줄인다.
    const radiusFor = (height: number) => {
      const progress = Math.min(1, Math.max(0, (height - collapsed) / Math.max(1, maxHeight() - collapsed)));
      const radiusProgress = Math.min(1, Math.max(0, (progress - 0.72) / 0.28));
      return Math.max(0, Math.round(34 * (1 - radiusProgress) * 10) / 10);
    };
    const setHeight = (height: number) => {
      const next = Math.min(maxHeight(), Math.max(MIN, height));
      panel.style.setProperty("--filter-drag-height", `${next}px`);
      panel.style.setProperty("--filter-drag-radius", `${radiusFor(next)}px`);
    };
    const setOffset = (offset: number) => panel.style.setProperty("--filter-drag-offset", `${Math.max(0, offset)}px`);

    function snap(height: number, expanded = false, middle = false) {
      window.clearTimeout(snapTimer);
      panel!.classList.remove("is-dragging");
      panel!.classList.add("is-drag-snap");
      panel!.classList.toggle("is-drag-expanded", expanded);
      panel!.classList.toggle("is-drag-middle", middle);
      setOffset(0);
      if (expanded) {
        panel!.style.setProperty("--filter-drag-height", `${viewport()}px`);
        panel!.style.setProperty("--filter-drag-radius", "0px");
      } else setHeight(height);
      snapTimer = window.setTimeout(() => {
        panel!.classList.remove("is-drag-snap");
        if (!expanded && !middle) {
          panel!.classList.remove("is-drag-expanded", "is-drag-middle");
          panel!.style.removeProperty("--filter-drag-height");
        }
        panel!.style.removeProperty("--filter-drag-offset");
      }, 320);
    }

    function apply(y: number) {
      if (!drag) return;
      const deltaY = y - drag.startY;
      if (Math.abs(deltaY) > 3) drag.moved = true;
      if (deltaY < 0) {
        setHeight(drag.startHeight - deltaY);
        setOffset(0);
        return;
      }
      // 아래로 끌면 먼저 높이를 줄이고(최소 220px), 더 끌면 시트를 아래로 민다.
      const reduction = Math.min(deltaY, Math.max(0, drag.startHeight - MIN));
      setHeight(drag.startHeight - reduction);
      setOffset(deltaY - reduction);
    }

    function start(event: PointerEvent) {
      if (!enabled() || (event.pointerType === "mouse" && event.button !== 0)) return;
      const target = event.target as Element;
      // 끌 수 있는 곳: 시트 위쪽(손잡이·제목 줄, 최소 96px). 목록 안 버튼·체크는 그대로 누른다.
      const panelRect = panel!.getBoundingClientRect();
      const headRect = panel!.querySelector(".filter-head")?.getBoundingClientRect();
      const zoneBottom = Math.min(panelRect.bottom, Math.max(panelRect.top + 96, headRect?.bottom ?? handle!.getBoundingClientRect().bottom + 40));
      if (event.clientY > zoneBottom) return;
      const interactive = target.closest("button,input,select,textarea,a,label");
      if (interactive && !interactive.closest(".filter-head")) return;
      window.clearTimeout(snapTimer);
      cancelAnimationFrame(frame);
      const height = panel!.getBoundingClientRect().height;
      const expanded = panel!.classList.contains("is-drag-expanded");
      if (expanded) {
        panel!.style.setProperty("--filter-drag-height", `${Math.min(height, viewport())}px`);
        panel!.style.setProperty("--filter-drag-radius", "0px");
      } else setHeight(height);
      setOffset(0);
      const now = performance.now();
      const fromHeaderControl = !!target.closest(".filter-head button");
      drag = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startHeight: height,
        startExpanded: expanded || height > collapsed + 8,
        startMiddle: !expanded && height < collapsed - 8,
        fromHeaderControl,
        moved: false,
        latestY: event.clientY,
        lastY: event.clientY,
        lastTime: now,
        velocityY: 0,
      };
      panel!.classList.remove("is-drag-snap", "is-drag-middle");
      panel!.classList.add("is-dragging");
      // 초기화·X 버튼은 그냥 누르면 눌리게 둔다(끌기가 시작될 때만 클릭을 막는다).
      if (!fromHeaderControl) {
        try {
          handle!.setPointerCapture(event.pointerId);
        } catch {
          // 이미 놓인 포인터
        }
        event.preventDefault();
      }
    }

    function move(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const now = performance.now();
      const instant = (event.clientY - drag.lastY) / Math.max(1, now - drag.lastTime);
      drag.velocityY = drag.velocityY * 0.65 + instant * 0.35;
      drag.lastY = event.clientY;
      drag.lastTime = now;
      drag.latestY = event.clientY;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => apply(drag?.latestY ?? event.clientY));
      event.preventDefault();
    }

    function finish(event: PointerEvent, cancelled = false) {
      const current = drag;
      if (!current || event.pointerId !== current.pointerId) return;
      cancelAnimationFrame(frame);
      if (!cancelled) apply(event.clientY);
      drag = null;
      try {
        handle!.releasePointerCapture(event.pointerId);
      } catch {
        // 이미 놓인 포인터
      }
      if (current.moved && current.fromHeaderControl) {
        window.addEventListener("click", (click) => (click.preventDefault(), click.stopPropagation()), { capture: true, once: true });
      }
      const deltaY = cancelled ? 0 : event.clientY - current.startY;
      const velocityY = cancelled ? 0 : current.velocityY;
      const full = viewport();
      const middle = middleHeight();
      const collapseDistance = Math.max(0, current.startHeight - middle);
      const middleThreshold = Math.max(50, Math.min(120, Math.round(collapseDistance * 0.25)));
      const quickUp = velocityY < -0.45 && deltaY < -20;
      const quickDown = velocityY > 0.45 && deltaY > 20;
      const height = Math.min(full, Math.max(MIN, current.startHeight - deltaY));
      const middleBoundary = (collapsed + middle) / 2;
      const fullBoundary = (full + collapsed) / 2;
      if (cancelled || !current.moved) return snap(current.startHeight, current.startExpanded, current.startMiddle);
      if (deltaY > collapseDistance + 140 || (quickDown && deltaY > collapseDistance + 100)) return closeRef.current();
      if (deltaY < -middleThreshold || quickUp) {
        if (!current.startMiddle) return snap(full, true);
        if (height >= fullBoundary) return snap(full, true);
        return height >= middleBoundary ? snap(collapsed) : snap(middle, false, true);
      }
      if (deltaY > middleThreshold || quickDown) {
        if (current.startExpanded && height > middleBoundary) return snap(collapsed);
        return snap(middle, false, true);
      }
      snap(current.startExpanded ? full : current.startMiddle ? middle : collapsed, current.startExpanded, current.startMiddle);
    }

    const cancel = (event: PointerEvent) => finish(event, true);
    const onResize = () => {
      if (!panel.classList.contains("is-drag-expanded")) return;
      panel.style.setProperty("--filter-drag-height", `${viewport()}px`);
      panel.style.setProperty("--filter-drag-radius", "0px");
    };
    // 처음 높이는 열린 뒤 잰다(끌기의 "처음 높이" 기준).
    const measure = requestAnimationFrame(() => (collapsed = panel.getBoundingClientRect().height));
    panel.addEventListener("pointerdown", start);
    window.addEventListener("pointermove", move, { passive: false, capture: true });
    window.addEventListener("pointerup", finish, { capture: true });
    window.addEventListener("pointercancel", cancel, { capture: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(measure);
      cancelAnimationFrame(frame);
      window.clearTimeout(snapTimer);
      panel.removeEventListener("pointerdown", start);
      window.removeEventListener("pointermove", move, { capture: true });
      window.removeEventListener("pointerup", finish, { capture: true });
      window.removeEventListener("pointercancel", cancel, { capture: true });
      window.removeEventListener("resize", onResize);
    };
  }, [panelRef, closeRef]);
}

/** 태블릿·모바일 필터. 고르는 동안은 초안만 바꾸고 "적용하기"를 눌러야 반영한다(시안과 같음). */
function FilterDrawer({
  filter,
  airlines,
  legs,
  options,
  onClose,
}: {
  filter: FlightFilter;
  airlines: string[];
  legs: Leg[];
  options: FlightOption[];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filter.filter);
  const panel = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  // 목록을 스크롤하는 동안 아래 "적용하기"를 내렸다가 멈추고 0.4초 뒤 다시 올린다(11/23 시안 handleFilterGroupsScroll).
  const [scrolling, setScrolling] = useState(false);
  const scrollTimer = useRef<number>(undefined);
  const onGroupsScroll = () => {
    if (panel.current?.classList.contains("is-dragging")) return;
    setScrolling(true);
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => setScrolling(false), 400);
  };

  // 닫기(X·배경·Esc·적용·아래로 끌기): 지금 높이·위치에서 아래로 내려간 뒤(0.34초) 내린다(11/23 시안 closeFilter).
  const close = () => {
    const element = panel.current;
    if (!element || closing) return;
    if (prefersReducedMotion() || !matchMedia("(max-width: 899px)").matches) return onClose();
    const height = element.getBoundingClientRect().height;
    element.style.setProperty("--filter-drag-height", `${height}px`);
    element.style.setProperty("--filter-drag-offset", getComputedStyle(element).getPropertyValue("--filter-drag-offset") || "0px");
    element.classList.remove("is-dragging", "is-drag-snap", "is-drag-expanded", "is-drag-middle");
    setClosing(true);
    requestAnimationFrame(() => element.classList.add("is-closing-out"));
    window.setTimeout(onClose, 340);
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useSheetDrag(panel, closeRef);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className={`modal-backdrop is-open${closing ? " is-closing" : ""}`} onClick={() => close()} />
      <div ref={panel} className={`filter-panel is-open${closing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="filter-title">
        {/* 11/23 시안: 손잡이·제목 줄을 끌어 높이를 바꾼다(useSheetDrag). */}
        <span className="filter-drag-handle" aria-hidden="true" />
        <div className="filter-head">
          <h2 id="filter-title">필터</h2>
          <button className="mobile-filter-reset" type="button" onClick={() => setDraft(EMPTY_FILTER)}>
            초기화
          </button>
          <button className="close-filter" type="button" aria-label="필터 닫기" onClick={() => close()}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 1l10 10M11 1 1 11" />
            </svg>
          </button>
        </div>
        <FilterGroups value={draft} onChange={setDraft} airlines={airlines} legs={legs} idPrefix="panel" options={options} panel onScroll={onGroupsScroll} />
        <div className={`filter-actions${scrolling ? " is-scroll-hidden" : ""}`}>
          <button className="reset-button" type="button" onClick={() => setDraft(EMPTY_FILTER)}>
            초기화
          </button>
          <button
            className="apply-button"
            type="button"
            onClick={() => {
              filter.setFilter(draft);
              close();
            }}
          >
            적용하기
          </button>
        </div>
      </div>
    </>
  );
}

/* ---------- 레이아웃 ---------- */

type QueryRequest = OneWaySearchRequest & { returnDate?: string };

const WEEKDAYS = "일월화수목금토";
const parseDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shortDate = (value: string) => {
  const date = parseDate(value);
  return `${date.getMonth() + 1}.${date.getDate()}`;
};
const dayLabel = (value: string) => `${shortDate(value)} ${WEEKDAYS[parseDate(value).getDay()]}`;
const nightsBetween = (from: string, to: string) => Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
const placeLabel = (option: LocationOption) => `${placeName(option)}(${option.code})`;

export function querySummary(request: QueryRequest) {
  const dates = request.returnDate
    ? `${dayLabel(request.outboundDate)} - ${dayLabel(request.returnDate)}`
    : dayLabel(request.outboundDate);
  const nights = request.returnDate ? nightsBetween(request.outboundDate, request.returnDate) : null;
  const people = [
    request.adults && `성인 ${request.adults}명`,
    request.children && `소아 ${request.children}명`,
    request.infantsInSeat + request.infantsOnLap && `유아 ${request.infantsInSeat + request.infantsOnLap}명`,
  ]
    .filter(Boolean)
    .join(", ");
  const travelClass = TRAVEL_CLASS_OPTIONS.find((option) => option.value === request.travelClass)?.label ?? "";
  return { dates, nights, people, travelClass };
}

/** 조건 바 + 필터 사이드바/드로어 + 결과 칸. 결과 칸 안의 내용은 children으로 받는다. */
export function FlightListLayout({
  request,
  locations,
  filter,
  airlines,
  legs,
  locked = false,
  options = [],
  stage = "outbound",
  children,
}: {
  request: QueryRequest;
  locations: SelectedLocations;
  filter: FlightFilter;
  airlines: string[];
  legs: Leg[];
  /** 왕복 최종 선택 요약을 보여 주는 동안 필터·정렬을 잠근다(시안 .is-disabled). */
  locked?: boolean;
  /** 지금 고르는 편의 목록(거르기 전). 필터 시트의 항공사 로고·편 수에 쓴다. */
  options?: FlightOption[];
  /** 지금 단계. 바뀌면 시안처럼 새 단계 내용을 떠오르게 한다(stage-revealing). */
  stage?: "outbound" | "return" | "complete";
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  // "수정하기"·모바일 요약 → 조건 수정 서랍(1105 시안). 닫으면 누른 버튼으로 포커스를 돌려준다.
  const [editOpen, setEditOpen] = useState(false);
  const editTrigger = useRef<HTMLButtonElement | null>(null);
  const onEdit = (event: { currentTarget: HTMLButtonElement }) => {
    editTrigger.current = event.currentTarget;
    setEditOpen(true);
  };
  const { dates, people, travelClass } = querySummary(request);
  const layout = useRef<HTMLElement>(null);

  // 단계가 바뀌면 1.8초 동안 stage-revealing + stage-return|complete(시안 playStageReveal). 처음 그릴 때는 하지 않는다.
  const previousStage = useRef(stage);
  useEffect(() => {
    const element = layout.current;
    if (!element || stage === previousStage.current) return;
    previousStage.current = stage;
    element.classList.remove("stage-revealing", "stage-return", "stage-complete");
    if (stage === "outbound") return;
    staggerCards(element);
    void element.offsetWidth;
    element.classList.add("stage-revealing", stage === "complete" ? "stage-complete" : "stage-return");
    const timer = setTimeout(() => element.classList.remove("stage-revealing", "stage-return", "stage-complete"), 1800);
    return () => clearTimeout(timer);
  }, [stage]);

  // 필터·정렬을 바꾸면 결과 카드를 차례로 다시 띄운다(시안 playFilterReveal, 1.5초).
  const firstFilter = useRef(true);
  const revealCycle = useRef(0);
  useLayoutEffect(() => {
    if (firstFilter.current) {
      firstFilter.current = false;
      return;
    }
    const list = layout.current?.querySelector(".flight-list");
    if (!list) return;
    revealCycle.current = 1 - revealCycle.current;
    list.classList.remove("filter-revealing");
    staggerCards(list);
    (list as HTMLElement).dataset.revealCycle = String(revealCycle.current);
    void (list as HTMLElement).offsetWidth;
    list.classList.add("filter-revealing");
    const cardCount = list.querySelectorAll(":scope > .flight-card").length;
    const timer = setTimeout(() => list.classList.remove("filter-revealing"), Math.max(1500, (cardCount - 1) * 60 + 420));
    return () => clearTimeout(timer);
  }, [filter.filter, filter.sort]);
  // 첫 결과를 그리는 시점부터 등장 클래스를 적용해 카드가 먼저 보이는 프레임을 없앤다.
  const [introVisible, setIntroVisible] = useState(true);
  const hasOptions = (options?.length ?? 0) > 0;
  useLayoutEffect(() => {
    const element = layout.current;
    if (!hasOptions || !introVisible || !element) return;
    const cardCount = element.querySelectorAll(".flight-list > .flight-card").length;
    const timer = setTimeout(() => setIntroVisible(false), Math.max(1600, (cardCount - 1) * 60 + 420));
    return () => clearTimeout(timer);
  }, [hasOptions, introVisible]);
  const route = `${placeLabel(locations.origin)} → ${placeLabel(locations.destination)}`;
  const divider = (
    <span className="query-divider" aria-hidden="true">
      ·
    </span>
  );
  const trip = request.returnDate ? "왕복" : "편도";

  return (
    <>
      <section className="desktop-query-bar" aria-label="현재 검색 조건">
        <div className="query-inner">
          <span className="query-item query-route">
            <img className="query-search-icon" src="/flight/search.svg" alt="" />
            <span>{placeLabel(locations.origin)}</span>
            <span className="query-route-arrow" aria-hidden="true">
              →
            </span>
            <span>{placeLabel(locations.destination)}</span>
          </span>
          <span className="query-badge">{trip}</span>
          {/* 900~1199px에서 두 줄로 나눌 자리(시안). */}
          <span className="query-line-break" aria-hidden="true" />
          {divider}
          <span className="query-item query-date">{dates}</span>
          {divider}
          <span className="query-item query-passenger">{people}</span>
          <span className="query-badge">{travelClass}</span>
          <button className="edit-search" type="button" onClick={onEdit}>
            수정하기
          </button>
        </div>
      </section>

      <main ref={layout} className={`page-layout${hasOptions && introVisible ? " is-intro" : ""}`}>
        {/* 모바일 요약: 경로·왕복 / 날짜 / 인원·좌석 3줄(1105 시안). */}
        <button className="mobile-summary" type="button" aria-label="검색 조건 수정" onClick={onEdit}>
          <span className="summary-topline">
            <span className="summary-route">{route}</span>
            <span className="summary-badge">{trip}</span>
          </span>
          <span className="summary-meta">
            <span className="summary-date">{dates}</span>
            <span className="summary-passengers">
              {people}&nbsp;&nbsp; <em>{travelClass}</em>
            </span>
          </span>
        </button>

        <aside className={`desktop-filter${locked ? " is-disabled" : ""}`} aria-label="항공권 필터" inert={locked}>
          <div className="filter-top">
            <button className="reset-link" type="button" onClick={filter.reset}>
              필터 초기화
            </button>
          </div>
          <FilterGroups value={filter.filter} onChange={filter.setFilter} airlines={airlines} legs={legs} idPrefix="side" />
        </aside>

        <section className="results-column">
          <div className="compact-toolbar">
            <button className="filter-trigger" type="button" disabled={locked} onClick={() => setDrawerOpen(true)}>
              <span className="filter-icon" aria-hidden="true" />
              필터
            </button>
            <SortMenu options={SORT_OPTIONS} value={filter.sort} onChange={filter.setSort} disabled={locked} />
          </div>
          {children}
        </section>
      </main>

      {drawerOpen && <FilterDrawer filter={filter} airlines={airlines} legs={legs} options={options} onClose={() => setDrawerOpen(false)} />}
      <SearchEditDrawer
        open={editOpen}
        request={request}
        locations={locations}
        onClose={() => {
          setEditOpen(false);
          editTrigger.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}

function Place({ option }: { option: LocationOption }) {
  const flag = FLAGS[option.countryNameKo];
  return (
    <>
      {flag && (
        <span className={`flag ${flagClass(flag)}`}>
          <img src={`/main/${flag}`} alt={option.countryNameKo} />
        </span>
      )}
      {/* 1199px 이하는 위 조건 줄·요약 카드에 전체 이름이 있어 제목은 공항 약칭+코드로 줄인다("인천(ICN)", 업계 방식, 2026-12-01). */}
      <span className="place-full">{placeName(option)}</span>
      <span className="place-short">{placeShortName(option)}</span>
      <span className="code">({option.code})</span>
    </>
  );
}

export function RouteHeading({ from, to, leg, filter, disabled = false }: { from: LocationOption; to: LocationOption; leg: string; filter: FlightFilter; disabled?: boolean }) {
  return (
    <div className="results-heading">
      <h1 className="route-title">
        <Place option={from} />
        <img className="route-arrow" src="/flight/route-arrow.svg" alt="" />
        <Place option={to} />
        <span className="leg">{leg}</span>
      </h1>
      <SortMenu options={SORT_OPTIONS} value={filter.sort} onChange={filter.setSort} className="desktop-sort" disabled={disabled} />
    </div>
  );
}

export function FlightListLoading() {
  return (
    <div className="flight-list-loading">
      <SiteLoader busy label="항공권 목록을 불러오는 중" />
    </div>
  );
}

const SHIFT_DAYS = 4;
const isoDate = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
const addDays = (value: string, days: number) => {
  const date = parseDate(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
};
/** 시안 표기: "10. 1 목" */
export const stripDay = (value: string) => {
  const date = parseDate(value);
  return `${date.getMonth() + 1}. ${date.getDate()} ${WEEKDAYS[date.getDay()]}`;
};

/**
 * 왕복 일정 띠(시안). 박수는 그대로 두고 출발일을 하루씩 옮긴 구간을 앞뒤 4개씩 보여 준다.
 * 구간을 누르면 그 날짜로 다시 검색한다(누를 때마다 SerpApi 1회). 화살표는 띠만 옆으로 넘긴다(검색 없음).
 */
export function DateShiftStrip({
  outboundDate,
  returnDate,
  disabled,
  onPick,
}: {
  outboundDate: string;
  returnDate: string;
  disabled: boolean;
  onPick: (outboundDate: string, returnDate: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const today = isoDate(new Date());
  const ranges = Array.from({ length: SHIFT_DAYS * 2 + 1 }, (_, index) => index - SHIFT_DAYS).map((shift) => ({
    shift,
    outbound: addDays(outboundDate, shift),
    back: addDays(returnDate, shift),
  }));

  const syncEdges = () => {
    const box = ref.current;
    if (!box) return;
    setEdges({ start: box.scrollLeft <= 1, end: box.scrollLeft >= box.scrollWidth - box.clientWidth - 1 });
  };

  // 지금 구간을 가운데로 맞춘다(시안 centerActiveDate).
  useEffect(() => {
    const box = ref.current;
    const active = box?.querySelector<HTMLElement>(".date-option.is-active");
    if (!box || !active) return;
    const [b, r] = [box.getBoundingClientRect(), active.getBoundingClientRect()];
    box.scrollLeft += r.left + r.width / 2 - (b.left + b.width / 2);
    syncEdges();
  }, [outboundDate, returnDate]);

  // 화살표: 띠 폭의 75%(최소 160px)씩 넘기고, 누른 화살표가 살짝 튀며 그 방향으로 밀린다(1111 시안 is-next-click).
  const move = (direction: 1 | -1, button: HTMLButtonElement) => {
    const box = ref.current;
    if (!box) return;
    box.scrollBy({ left: direction * Math.max(160, box.clientWidth * 0.75) });
    const name = direction > 0 ? "is-next-click" : "is-previous-click";
    button.classList.remove(name);
    void button.offsetWidth;
    button.classList.add(name);
    setTimeout(() => button.classList.remove(name), 340);
  };

  return (
    <nav className="date-strip" aria-label="여행 날짜별로 다시 검색">
      <button className="date-arrow previous" type="button" aria-label="이전 날짜" disabled={edges.start} onClick={(event) => move(-1, event.currentTarget)}>
        <img src="/flight/chevron-left.svg" alt="" />
      </button>
      <div className="date-options" ref={ref} onScroll={syncEdges}>
        <div className="date-options-track">
          {ranges.map(({ shift, outbound, back }) => (
            <Fragment key={shift}>
              <span className="date-separator" aria-hidden="true">
                |
              </span>
              <button
                className={`date-option${shift === 0 ? " is-active" : ""}`}
                type="button"
                aria-pressed={shift === 0}
                // 지난 날짜로는 검색할 수 없다.
                disabled={disabled || outbound < today}
                onClick={() => { if (shift !== 0) onPick(outbound, back); }}
              >
                {stripDay(outbound)} - {stripDay(back)}
              </button>
            </Fragment>
          ))}
        </div>
      </div>
      <button className="date-arrow next" type="button" aria-label="다음 날짜" disabled={edges.end} onClick={(event) => move(1, event.currentTarget)}>
        <img src="/flight/chevron-right.svg" alt="" />
      </button>
    </nav>
  );
}

/* ---------- 왕복 최종 선택 요약 ---------- */

/** 시안 요약 화살표(final-trip-arrow). */
const TRIP_ARROW = "M7.3 0 0 7l7.3 7 1.8-1.9L3.9 8.3h24.2l-5.2 3.8 1.8 1.9L32 7l-7.3-7-1.8 1.9 5.2 3.8H3.9l5.2-3.8L7.3 0Z";
/** 편도: 같은 화살표의 오른쪽 머리만. */
const ONE_WAY_ARROW = "M24.7 0 32 7l-7.3 7-1.8-1.9 5.2-3.8H0V5.7h28.1l-5.2-3.8L24.7 0Z";

function FinalCountry({ option }: { option: LocationOption }) {
  const flag = FLAGS[option.countryNameKo];
  return (
    <span className="final-country">
      {flag && (
        <span className={`final-flag final-${flagClass(flag)}`}>
          <img src={`/main/${flag}`} alt={option.countryNameKo} />
        </span>
      )}
      <strong>{cityName(option)}</strong>
    </span>
  );
}

/**
 * 시안 왕복 최종 선택(#finalSelection). 오는편까지 고르면 목록 대신 보여 준다.
 * 카드는 누를 수 없고, 하트는 왕복 한 쌍을 담으므로 오는편 카드에만 둔다(목록과 같은 규칙).
 */
export function FinalSelection({
  request,
  locations,
  outbound,
  inbound,
  heart,
  onChangeOutbound,
  onChangeReturn,
  onBook,
  roundTripPrice,
}: {
  request: OneWaySearchRequest & { returnDate?: string };
  locations: SelectedLocations;
  outbound: FlightOption;
  /** 편도는 없다(가는편 카드 1장, 하트는 그 카드에). */
  inbound?: FlightOption;
  heart?: ReactNode;
  onChangeOutbound: () => void;
  onChangeReturn?: () => void;
  onBook: () => void;
  /**
   * AI 왕복 조합처럼 편별 가격 없이 왕복 총액만 있을 때. 가는편 카드는 가격을 비우고 오는편 카드에 총액을 보여 준다
   * (조건 검색 흐름의 오는편 price도 같은 왕복 총액이다).
   */
  roundTripPrice?: number | null;
}) {
  const { dates, nights, people, travelClass } = querySummary(request);
  const total = roundTripPrice !== undefined && !!inbound;
  // 총액: 왕복은 오는편 price(또는 AI 조합 price)가 이미 왕복 총액이다(두 편을 더하지 않는다). 편도는 편도 요금.
  const totalPrice = inbound ? (total ? roundTripPrice : inbound.price) : outbound.price;
  return (
    <section className="final-selection" aria-live="polite">
      <div className="final-leg">
        <div className="final-leg-heading">
          <div className="final-leg-title">
            <h2>{cityName(locations.destination)} 가는편</h2>
            <time dateTime={request.outboundDate}>{stripDay(request.outboundDate)}</time>
          </div>
          <button type="button" className="final-change" onClick={onChangeOutbound}>
            변경하기
          </button>
        </div>
        {/* 가는편 price는 목록과 같은 "최저 가능 왕복 총액"이라 시안처럼 '부터'를 붙인다. */}
        {/* 하트 자리를 비워 두어 오는편 카드와 시각 위치를 맞춘다. */}
        <FlightCard
          option={outbound}
          priceSuffix={inbound ? "부터" : undefined}
          hidePrice={total}
          heart={inbound ? <span className="heart-button" aria-hidden="true" style={{ visibility: "hidden" }} /> : heart}
        />
      </div>
      {inbound && request.returnDate && (
        <div className="final-leg">
          <div className="final-leg-heading">
            <div className="final-leg-title">
              <h2>{cityName(locations.origin)} 오는편</h2>
              <time dateTime={request.returnDate}>{stripDay(request.returnDate)}</time>
            </div>
            <button type="button" className="final-change" onClick={onChangeReturn}>
              변경하기
            </button>
          </div>
          <FlightCard option={total ? { ...inbound, price: roundTripPrice } : inbound} heart={heart} />
        </div>
      )}
      <div className="final-trip-summary">
        <div className="final-trip-copy">
          <div className="final-trip-route">
            <FinalCountry option={locations.origin} />
            <svg className="final-trip-arrow" viewBox="0 0 32 14" aria-hidden="true">
              <path fill="#ccc" d={inbound ? TRIP_ARROW : ONE_WAY_ARROW} />
            </svg>
            <FinalCountry option={locations.destination} />
            <span className="final-trip-badge">{inbound ? "왕복" : "편도"}</span>
          </div>
          <div className="final-trip-meta">
            <span className="final-meta-group">
              <span>{dates}</span>
              {nights != null && (
                <>
                  <span className="final-meta-dot" aria-hidden="true" />
                  <span className="final-meta-secondary">
                    {nights}박 {nights + 1}일
                  </span>
                </>
              )}
            </span>
            <span className="final-meta-group">
              <span>{people}</span>
              <span className="final-meta-dot" aria-hidden="true" />
              <span className="final-meta-secondary">{travelClass}</span>
            </span>
          </div>
        </div>
        <div className="final-trip-actions">
          <div className="final-total" aria-live="polite">
            <span>총</span>
            <strong>{totalPrice == null ? "가격 정보 없음" : `${totalPrice.toLocaleString("ko-KR")} 원`}</strong>
          </div>
          <button className="booking-cta" type="button" onClick={onBook}>
            <span>예약하자 GO</span>
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- 카드 ---------- */

export function FlightCard({
  option,
  revealIndex,
  priceSuffix,
  onSelect,
  disabled = false,
  chosen = false,
  heart,
  hidePrice = false,
}: {
  option: FlightOption;
  /** 목록에서의 현재 순서. 첫 렌더부터 등장 애니메이션의 지연 시간을 정한다. */
  revealIndex?: number;
  priceSuffix?: string;
  /** 편별 가격이 없는 경우(AI 왕복 조합의 가는편) 가격 칸을 비운다. */
  hidePrice?: boolean;
  onSelect?: () => void;
  disabled?: boolean;
  chosen?: boolean;
  heart?: ReactNode;
}) {
  const first = option.segments[0];
  const last = option.segments[option.segments.length - 1];
  const airlines = airlinesOf(option).join(", ") || "항공사 정보 없음";
  // 편 전체 로고가 비어 있는 응답이 있어 첫 구간 로고로 대신한다(AI 카드와 같은 규칙).
  const logo = option.airlineLogo ?? first?.airlineLogo;
  const select = () => !disabled && onSelect?.();
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    select();
  };
  const interactive = onSelect
    ? { role: "button", tabIndex: 0, "aria-disabled": disabled || undefined, onClick: select, onKeyDown }
    : {};

  return (
    <article
      className={`flight-card${chosen ? " is-chosen" : ""}`}
      style={revealIndex == null ? undefined : { "--flight-card-stagger": `${revealIndex * 60}ms` } as CSSProperties}
      aria-label={`${airlines} ${first?.departure?.localTime ?? ""} 출발`}
      {...interactive}
    >
      <span className="airline">
        {logo ? (
          <span className="airline-logo">
            <img src={logo} alt="" />
          </span>
        ) : (
          // 로고가 없으면 시안의 대체 로고처럼 항공사 이름 첫 글자를 보여 준다.
          <span className="airline-logo logo-fallback" aria-hidden="true">
            {airlines.slice(0, 1)}
          </span>
        )}
        <span className="airline-copy">
          <span className="airline-name">{airlines}</span>
          <small>{option.stops === 0 ? "직항" : `경유 ${option.stops}회`}</small>
        </span>
      </span>
      <span className="flight-route">
        <span className="airport departure">
          <time>{first?.departure?.localTime?.slice(11) ?? "-"}</time>
          <span>{first?.departure?.code}</span>
        </span>
        <span className="route-line" aria-hidden="true" />
        <span className="journey-info">
          <span className="journey-plane">
            <img src="/flight/airplane.svg" alt="" />
          </span>
          <span className="duration">{formatMinutes(option.totalDurationMinutes)}</span>
        </span>
        <span className="route-line" aria-hidden="true" />
        <span className="airport arrival">
          <time>{last?.arrival?.localTime?.slice(11) ?? "-"}</time>
          <span>{last?.arrival?.code}</span>
        </span>
      </span>
      <span className="card-action">
        {/* 가격을 비워도 칸은 남겨 다른 카드와 시각 위치를 맞춘다. */}
        <span className="price">
          {hidePrice ? (
            <strong aria-hidden="true" style={{ visibility: "hidden" }}>
              -
            </strong>
          ) : (
            <>
              <strong>{option.price == null ? "가격 정보 없음" : `${option.price.toLocaleString("ko-KR")} 원`}</strong>
              {priceSuffix && option.price != null && <small>{priceSuffix}</small>}
            </>
          )}
        </span>
        {heart}
      </span>
    </article>
  );
}

/**
 * 카드 하트. 왕복은 선택한 가는편 + 이 오는편 한 쌍, 편도는 이 항공편을 담는다.
 * ponytail: 담긴 상태는 카드가 다시 그려지면 잊는다(목록을 다시 열면 빈 하트). 위시리스트 목록과 대조가 필요하면
 * GET /api/v1/users/me/flight-wishlists 응답을 편명·시각으로 맞춰 보는 방식으로 추가.
 */
export function FlightHeart({
  request,
  notify,
  className = "heart-button",
}: {
  request: Omit<FlightWishlistRequest, "price"> & { price: number | null };
  notify: (message: string) => void;
  /** 메인 AI 검색 카드는 시안 클래스(ai-flight-heart)를 쓴다. */
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  /** 담은 항목 id. 다른 곳에서 이미 담겨 id를 모르면 "duplicate". */
  const [saved, setSaved] = useState<number | "duplicate" | null>(null);
  const [pending, setPending] = useState(false);
  const { price } = request;

  async function toggle() {
    if (price == null) {
      notify("가격 정보가 없어 담을 수 없어요.");
      return;
    }
    if (saved === "duplicate") {
      notify("이미 담긴 항공권이에요. 위시리스트 화면에서 뺄 수 있어요.");
      return;
    }

    setPending(true);
    const result =
      saved === null
        ? await postJson<FlightWishlistItem>("/api/v1/users/me/flight-wishlists", { ...request, price } satisfies FlightWishlistRequest)
        : await requestJson<void>(`/api/v1/users/me/flight-wishlists/${saved}`, { method: "DELETE" });
    setPending(false);

    if (result.ok || (saved !== null && result.status === 404)) {
      // 404는 이미 지워진 항목이라 성공과 같이 처리한다(위시리스트 화면과 같은 규칙).
      setSaved(saved === null && result.ok ? (result.data as FlightWishlistItem).wishlistId : null);
      notify(saved === null ? "위시리스트에 담았어요." : "위시리스트에서 뺐어요.");
    } else if (result.status === 401) {
      notify("로그인이 필요해요. 로그인 화면으로 이동합니다.");
      // 토스트를 읽을 틈을 두고 이동한다(둘러보기 하트와 같은 규칙).
      window.setTimeout(() => router.push(loginHref(pathname)), 1000);
    } else if (result.code === "DUPLICATE_WISHLIST") {
      setSaved("duplicate");
      notify("이미 위시리스트에 담긴 항공권이에요.");
    } else {
      notify(result.message);
    }
  }

  const on = saved !== null;
  const button = useRef<HTMLButtonElement>(null);
  // 담기·빼기가 성공하면 하트가 튀고(담을 때는 테두리 빛과 점이 퍼진다) 애니메이션이 끝나면 클래스를 지운다.
  const firstOn = useRef(on);
  useEffect(() => {
    const element = button.current;
    if (!element || on === firstOn.current) return;
    firstOn.current = on;
    element.classList.remove("is-activating", "is-deactivating");
    void element.offsetWidth;
    element.classList.add(on ? "is-activating" : "is-deactivating");
    const timer = setTimeout(() => element.classList.remove("is-activating", "is-deactivating"), 600);
    return () => clearTimeout(timer);
  }, [on]);

  return (
    <button
      ref={button}
      className={className}
      type="button"
      aria-label={on ? "위시리스트에서 빼기" : "위시리스트에 담기"}
      aria-pressed={on}
      disabled={pending}
      onClick={(event) => {
        event.stopPropagation();
        void toggle();
      }}
    >
      <span className="heart-icon ai-heart-icon" aria-hidden="true">
        <img className="heart-icon-stroke ai-heart-stroke" src="/flight/heart-stroke.svg" alt="" />
        <img className="heart-icon-fill ai-heart-fill" src="/flight/heart-fill.svg" alt="" />
      </span>
      <span className="heart-burst ai-heart-burst" aria-hidden="true" />
    </button>
  );
}

/** 오류 문구. 검색 세션이 만료됐으면 처음부터 다시 검색하는 버튼을 함께 보여 준다. */
export function ListAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <p className="alert" role="alert">
      {message}
      {onRetry && (
        <button type="button" onClick={onRetry}>
          다시 검색하기
        </button>
      )}
    </p>
  );
}
