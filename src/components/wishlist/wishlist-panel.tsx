"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { EmptyMessage, ErrorAlert } from "@/components/flight/flow-ui";
import { FlightWishlistCard } from "@/components/wishlist/flight-wishlist-card";
import { PlaceWishlistCard } from "@/components/wishlist/place-wishlist-card";
import { useWishlistRemovalToast, type RemovedWishlistItem } from "@/components/wishlist/wishlist-removal-toast";
import { loginHref } from "@/lib/auth-client";
import { WISHLIST_URL, type PlaceKind, type PlaceWishlistItem } from "@/lib/explore";
import { requestJson, type RequestResult } from "@/lib/flight-client";
import type { FlightWishlistItem } from "@/lib/flight-types";

const TABS = [
  { id: "flight", label: "항공권" },
  { id: "attraction", label: "관광명소" },
  { id: "food", label: "음식" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const FLIGHT_SORT_OPTIONS = {
  desc: "비싼 가격순",
  asc: "낮은 가격순",
  original: "저장한 순서",
} as const;

type FlightSort = keyof typeof FLIGHT_SORT_OPTIONS;

export function WishlistPanel({ sessionVersion }: { sessionVersion: number }) {
  const [tab, setTab] = useState<TabId>("flight");
  const [flightSort, setFlightSort] = useState<FlightSort>("desc");
  const { deleteItem, toast, revision, mutating } = useWishlistRemovalToast(sessionVersion, tab);
  const listKey = `${sessionVersion}-${revision}`;
  const tabList = useRef<HTMLDivElement>(null);
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);

  useLayoutEffect(() => {
    const list = tabList.current;
    const selected = tabButtons.current[TABS.findIndex(({ id }) => id === tab)];
    if (!list || !selected) return;

    function positionIndicator() {
      if (!list || !selected) return;
      list.style.setProperty("--wishlist-tab-x", `${selected.offsetLeft}px`);
      list.style.setProperty("--wishlist-tab-width", `${selected.offsetWidth}px`);
      list.dataset.indicatorReady = "true";
    }

    positionIndicator();
    const observer = new ResizeObserver(positionIndicator);
    for (const button of tabButtons.current) {
      if (button) observer.observe(button);
    }
    return () => observer.disconnect();
  }, [tab]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    switch (event.key) {
      case "ArrowRight": nextIndex = (index + 1) % TABS.length; break;
      case "ArrowLeft": nextIndex = (index + TABS.length - 1) % TABS.length; break;
      case "Home": nextIndex = 0; break;
      case "End": nextIndex = TABS.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setTab(TABS[nextIndex].id);
    tabButtons.current[nextIndex]?.focus();
  }

  return (
    <div>
      <div ref={tabList} role="tablist" aria-label="위시리스트 종류" className="wishlist-tabs">
        {TABS.map(({ id, label }, index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            ref={(button) => { tabButtons.current[index] = button; }}
            onClick={() => setTab(id)}
            onKeyDown={(event) => handleTabKey(event, index)}
            className="wishlist-tab"
          >
            <span className="wishlist-tab-content">
              <span className={`wishlist-tab-icon wishlist-tab-icon-${id}`} aria-hidden="true" />
              <span>{label}</span>
            </span>
          </button>
        ))}
      </div>

      {TABS.map(({ id }) => (
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`}
          className="wishlist-tab-panel" hidden={id !== tab} tabIndex={0}>
          {id === tab && (id === "flight"
            ? <FlightWishlist key={listKey} sort={flightSort} onSortChange={setFlightSort} deleteItem={deleteItem} mutating={mutating} />
            : <PlaceWishlist key={listKey} kind={id} deleteItem={deleteItem} mutating={mutating} />)}
        </div>
      ))}
      {toast}
    </div>
  );
}

type RemovalProps = {
  deleteItem: (removed: RemovedWishlistItem) => Promise<RequestResult<void> | undefined>;
  mutating: boolean;
};

function FlightWishlist({ sort, onSortChange, deleteItem, mutating }: RemovalProps & {
  sort: FlightSort;
  onSortChange: (sort: FlightSort) => void;
}) {
  const [items, setItems] = useState<FlightWishlistItem[] | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    requestJson<FlightWishlistItem[]>("/api/v1/users/me/flight-wishlists", {
      signal: controller.signal,
    })
      .then((result) => {
        if (result.ok) setItems(result.data);
        else if (result.status === 401) setNeedsLogin(true);
        else setError(result.message);
      })
      .catch(() => {
        // 언마운트로 취소된 요청
      });

    return () => controller.abort();
  }, []);

  async function remove(item: FlightWishlistItem) {
    if (mutating) return;
    const { wishlistId } = item;
    setDeletingId(wishlistId);
    setError("");

    const result = await deleteItem({ kind: "flight", item });

    setDeletingId(null);
    if (!result) return;

    // 404는 이미 지워진 항목이라 성공과 같이 목록에서 뺀다.
    if (result.ok || result.status === 404) {
      setItems((current) => current?.filter((item) => item.wishlistId !== wishlistId) ?? null);
    } else if (result.status === 401) {
      setNeedsLogin(true);
    } else {
      setError(result.message);
    }
  }

  if (needsLogin) return <LoginNotice />;

  if (!items) {
    return error ? (
      <ErrorAlert message={error} />
    ) : (
      <p role="status" className="text-sm text-slate-500">
        위시리스트를 불러오는 중...
      </p>
    );
  }

  const sortedItems = sort === "original" ? items : [...items].sort((first, second) =>
    sort === "asc" ? first.savedPrice - second.savedPrice : second.savedPrice - first.savedPrice,
  );

  return (
    <section className="wishlist-flights" aria-label="저장한 항공권">
      <div className="wishlist-flight-toolbar">
        <p role="status">{items.length}개</p>
        <select
          className="wishlist-flight-sort"
          aria-label="항공권 정렬"
          value={sort}
          disabled={items.length === 0}
          onChange={(event) => onSortChange(event.target.value as FlightSort)}
        >
          {Object.entries(FLIGHT_SORT_OPTIONS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <ErrorAlert message={error} />
      {items.length === 0 ? (
        <EmptyMessage>
          아직 담은 항공권이 없습니다.{" "}
          <Link href="/" className="font-bold text-blue-700 underline">
            항공권 검색하기
          </Link>
        </EmptyMessage>
      ) : (
        <p className="wishlist-flight-notice">
          담을 당시의 정보와 가격입니다. 현재 가격과 다를 수 있어요.
        </p>
      )}
      {items.length > 0 && (
        <div className="wishlist-flight-cards">
          {sortedItems.map((item, index) => (
            <FlightWishlistCard
              key={item.wishlistId}
              item={item}
              index={index}
              deleting={deletingId === item.wishlistId}
              disabled={mutating}
              onDelete={() => void remove(item)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** 로그인 후 위시리스트 화면으로 돌아온다. */
function LoginNotice() {
  return (
    <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
      위시리스트는 로그인 후 이용할 수 있습니다.{" "}
      <Link href={loginHref("/wishlist")} className="font-bold underline">
        로그인하기
      </Link>
    </p>
  );
}

const EMPTY_LABEL: Record<PlaceKind, string> = { attraction: "관광명소가", food: "음식이" };
const PLACE_LIST_LABEL: Record<PlaceKind, string> = { attraction: "저장한 관광명소", food: "저장한 음식" };

/** 관광명소·음식 위시리스트. 항공권 목록과 같은 규칙으로 불러오고 지운다(404는 이미 삭제된 항목). */
function PlaceWishlist({ kind, deleteItem, mutating }: RemovalProps & { kind: PlaceKind }) {
  const [items, setItems] = useState<PlaceWishlistItem[] | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    requestJson<PlaceWishlistItem[]>(WISHLIST_URL[kind], { signal: controller.signal })
      .then((result) => {
        if (result.ok) setItems(result.data);
        else if (result.status === 401) setNeedsLogin(true);
        else setError(result.message);
      })
      .catch(() => {
        // 언마운트로 취소된 요청
      });

    return () => controller.abort();
  }, [kind]);

  async function remove(item: PlaceWishlistItem) {
    if (mutating) return;
    const { wishlistId } = item;
    setDeletingId(wishlistId);
    setError("");

    const result = await deleteItem({ kind, item });

    setDeletingId(null);
    if (!result) return;

    if (result.ok || result.status === 404) {
      setItems((current) => current?.filter((item) => item.wishlistId !== wishlistId) ?? null);
    } else if (result.status === 401) {
      setNeedsLogin(true);
    } else {
      setError(result.message);
    }
  }

  if (needsLogin) return <LoginNotice />;

  if (!items) {
    return error ? (
      <ErrorAlert message={error} />
    ) : (
      <p role="status" className="text-sm text-slate-500">
        위시리스트를 불러오는 중...
      </p>
    );
  }

  return (
    <section className="space-y-3">
      <ErrorAlert message={error} />
      {items.length === 0 ? (
        <EmptyMessage>
          아직 담은 {EMPTY_LABEL[kind]} 없습니다.{" "}
          <Link href="/explore" className="font-bold text-blue-700 underline">
            둘러보기
          </Link>
        </EmptyMessage>
      ) : (
        <ul className="wishlist-place-list" role="list" aria-label={PLACE_LIST_LABEL[kind]}>
          {items.map((item, index) => (
            <li key={item.wishlistId} className="wishlist-place-item wishlist-card-enter"
              style={{ animationDelay: `${index * 35}ms` }}>
              <PlaceWishlistCard
                item={item}
                loadPhotoEarly={index < 4}
                deleting={deletingId === item.wishlistId}
                disabled={mutating}
                onDelete={() => void remove(item)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
