import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeOf, WISHLIST_URL, wishlistBody, type PlaceKind, type PlaceWishlistItem } from "@/lib/explore";
import { postJson, requestJson } from "@/lib/flight-client";
import type { FlightWishlistItem, FlightWishlistRequest } from "@/lib/flight-types";

export type RemovedWishlistItem =
  | { kind: "flight"; item: FlightWishlistItem }
  | { kind: PlaceKind; item: PlaceWishlistItem };

const FLIGHT_ENDPOINT = "/api/v1/users/me/flight-wishlists";

function endpointFor(kind: RemovedWishlistItem["kind"]) {
  return kind === "flight" ? FLIGHT_ENDPOINT : WISHLIST_URL[kind];
}

function restoreItem(removed: RemovedWishlistItem) {
  if (removed.kind !== "flight") {
    return postJson(WISHLIST_URL[removed.kind], wishlistBody(removed.kind, placeOf(removed.item).id));
  }

  const { savedPrice, stayMinutes, sameAirline, adults, children, infantsInSeat, infantsOnLap,
    travelClass, outbound, inbound } = removed.item;

  // 저장 스냅샷에는 검색 세션의 항공편 ID가 없으며, 저장 API도 이 ID를 사용하지 않는다.
  const body: Omit<FlightWishlistRequest, "outbound" | "inbound"> &
    Pick<FlightWishlistItem, "outbound" | "inbound"> = {
    price: savedPrice, stayMinutes, sameAirline, adults, children, infantsInSeat, infantsOnLap,
    travelClass, outbound, inbound,
  };
  return postJson(FLIGHT_ENDPOINT, body);
}

type Notice = {
  removed: RemovedWishlistItem;
  message: string;
  session: number;
  visible: boolean;
};

export function useWishlistRemovalToast(session: number, tab: RemovedWishlistItem["kind"]) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [mutation, setMutation] = useState<"delete" | "restore" | null>(null);
  const [revision, setRevision] = useState(0);
  const currentView = useRef({ session, tab });
  const mutationInProgress = useRef(false);

  useLayoutEffect(() => {
    currentView.current = { session, tab };
  }, [session, tab]);

  const visible = notice?.session === session && notice.visible;
  const restoring = mutation === "restore";

  useEffect(() => {
    if (!visible || restoring) return;
    const timer = window.setTimeout(() => {
      setNotice((current) => current === notice ? { ...current, visible: false } : current);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [notice, restoring, visible]);

  function announceRemoval(removed: RemovedWishlistItem) {
    if (currentView.current.session !== session) return;
    const message = removed.kind === "flight"
      ? "항공권을 위시리스트에서 삭제했어요."
      : `${placeOf(removed.item).name}을 위시리스트에서 삭제했어요.`;
    setNotice({ removed, message, session, visible: true });
  }

  async function deleteItem(removed: RemovedWishlistItem) {
    if (mutationInProgress.current) return;
    const viewAtStart = currentView.current;
    mutationInProgress.current = true;
    setMutation("delete");
    const result = await requestJson<void>(`${endpointFor(removed.kind)}/${removed.item.wishlistId}`, { method: "DELETE" });
    mutationInProgress.current = false;
    setMutation(null);
    if (result.ok || result.status === 404) {
      announceRemoval(removed);
      const view = currentView.current;
      // 탭을 나갔다가 돌아오는 동안 읽은 목록에는 삭제 전 항목이 남아 있을 수 있다.
      if (view !== viewAtStart && view.session === session && view.tab === removed.kind) {
        setRevision((value) => value + 1);
      }
    }
    return result;
  }

  async function undo() {
    if (!notice || !visible || mutationInProgress.current) return;
    mutationInProgress.current = true;
    setMutation("restore");
    const result = await restoreItem(notice.removed);
    mutationInProgress.current = false;
    setMutation(null);
    if (currentView.current.session !== session) return;

    if (result.ok || result.code === "DUPLICATE_WISHLIST") {
      setNotice((current) => current === notice ? { ...notice, visible: false } : current);
      setRevision((value) => value + 1);
    } else {
      setNotice((current) => current === notice
        ? { ...notice, message: result.message || "항목을 복원하지 못했어요." }
        : current);
    }
  }

  const toast = (
    <>
      <span className="sr-only" role="status">{visible ? notice.message : ""}</span>
      <div className={`wishlist-toast${visible ? " is-visible" : ""}`} aria-hidden={!visible}>
        <span className="wishlist-toast-message" aria-hidden="true">{notice?.message}</span>
        <button
          className="wishlist-toast-undo"
          type="button"
          disabled={!visible || mutation !== null}
          aria-busy={restoring || undefined}
          onClick={() => void undo()}
        >
          되돌리기
        </button>
      </div>
    </>
  );

  return { deleteItem, toast, revision, mutating: mutation !== null };
}
