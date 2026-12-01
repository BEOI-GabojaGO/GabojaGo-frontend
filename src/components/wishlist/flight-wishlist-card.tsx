import Image from "next/image";
import { useState } from "react";
import { TRAVEL_CLASS_OPTIONS } from "@/components/flight/search-condition-fields";
import { formatMinutes, formatPrice } from "@/lib/flight-client";
import type { Airport, FlightWishlistItem } from "@/lib/flight-types";

function FlightAirport({ airport, label }: { airport?: Airport | null; label: string }) {
  const localTime = airport?.localTime;

  return (
    <div className="wishlist-flight-airport">
      <span className="sr-only">{label}</span>
      {localTime ? (
        <time dateTime={localTime.replace(" ", "T")} title={localTime} aria-label={localTime}>
          {localTime.slice(-5)}
        </time>
      ) : <strong aria-label="시각 정보 없음">–</strong>}
      <span title={airport?.name ?? undefined}>{airport?.code || "–"}</span>
    </div>
  );
}

function AirlineLogo({ logo }: { logo?: string | null }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className="wishlist-airline-logo">
      {logo && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- 저장된 항공권의 원격 로고를 표시한다.
        <img src={logo} alt="" width={40} height={40} onError={() => setFailed(true)} />
      ) : <Image src="/flight/airplane.svg" alt="" width={20} height={20} />}
    </span>
  );
}

function WishlistFlightLeg({ option, label }: { option: FlightWishlistItem["outbound"]; label?: string }) {
  const first = option.segments[0];
  const last = option.segments.at(-1);
  const airlines = [...new Set(option.segments.map((segment) => segment.airline).filter(Boolean))];
  const logo = option.airlineLogo || first?.airlineLogo;

  return (
    <div className="wishlist-flight-leg">
      {label && <p className="wishlist-flight-leg-label">{label}</p>}
      <div className="wishlist-flight-airline">
        <AirlineLogo key={logo} logo={logo} />
        <div>
          <p>{airlines.join(" · ") || "항공사 정보 없음"}</p>
          <small>{option.stops > 0 ? `경유 ${option.stops}회` : "직항"}</small>
        </div>
      </div>
      <div className="wishlist-flight-route">
        <FlightAirport airport={first?.departure} label="출발" />
        <div className="wishlist-flight-route-middle">
          <span className="wishlist-flight-route-line">
            <Image src="/flight/airplane.svg" alt="" width={22} height={22} />
          </span>
          <small>{formatMinutes(option.totalDurationMinutes)}</small>
        </div>
        <FlightAirport airport={last?.arrival} label="도착" />
      </div>
    </div>
  );
}

export function FlightWishlistCard({
  item,
  index,
  deleting,
  disabled,
  onDelete,
}: {
  item: FlightWishlistItem;
  index: number;
  deleting: boolean;
  disabled: boolean;
  onDelete: () => void;
}) {
  const travelers = item.adults + item.children + item.infantsInSeat + item.infantsOnLap;
  const travelClass = TRAVEL_CLASS_OPTIONS.find((option) => option.value === item.travelClass)?.label;
  const roundTrip = item.tripType === "ROUND_TRIP";
  const price = !item.currency || item.currency === "KRW"
    ? formatPrice(item.savedPrice)
    : `${item.savedPrice.toLocaleString("ko-KR")} ${item.currency}`;

  return (
    <article className="wishlist-flight-card wishlist-card-enter"
      style={{ animationDelay: `${index * 35}ms` }}
      aria-label={roundTrip ? "왕복 항공권" : "편도 항공권"}>
      <div className="wishlist-flight-legs">
        <WishlistFlightLeg option={item.outbound} label={roundTrip ? "가는편" : undefined} />
        {item.inbound && <WishlistFlightLeg option={item.inbound} label="오는편" />}
      </div>
      <div className="wishlist-flight-action">
        <div className="wishlist-flight-price">
          <strong>{price}</strong>
          <small>{[roundTrip ? "왕복 총액" : "편도 요금", `${travelers}명`, travelClass].filter(Boolean).join(" · ")}</small>
        </div>
        <button
          className="wishlist-flight-heart"
          type="button"
          aria-label={deleting ? "항공권 삭제 중" : "위시리스트에서 항공권 빼기"}
          aria-busy={deleting || undefined}
          disabled={disabled}
          onClick={onDelete}
        >
          <Image src="/flight/heart-fill.svg" alt="" width={20} height={20} />
        </button>
      </div>
    </article>
  );
}
