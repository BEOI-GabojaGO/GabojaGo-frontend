import "server-only";

import { fetchBackend } from "@/lib/backend-proxy";
import type { InitialSearch } from "@/lib/flight-search-params";
import type { FlightSearchRequest, LocationOption, OneWaySearchRequest, TravelClass } from "@/lib/flight-types";
import { findLocation } from "@/lib/locations";

// 메인·항공권 목록 페이지(서버)가 주소의 검색 조건을 다시 읽는다. 출발지·도착지(`type:code`)는 백엔드 기준 데이터로 되살린다.

type SearchParams = Record<string, string | string[] | undefined>;

/** 백엔드가 이보다 늦으면 복사본(locations.ts)으로 되살린다. 페이지가 오래 멈추지 않게 한다. */
const LOOKUP_TIMEOUT_MS = 2000;

/** 메인 주소의 search=condition 조건. 오는 날이 있으면 왕복, 없으면 편도. 형식이 맞지 않으면 null(기본 화면). */
export async function readConditionSearchParams(
  params: SearchParams,
): Promise<InitialSearch<OneWaySearchRequest & { returnDate?: string }> | null> {
  if (params.search !== "condition") return null;
  return (await readRoundTripSearchParams(params)) ?? readOneWaySearchParams(params);
}

/** 쿼리가 없거나 형식이 맞지 않으면 null(자동 검색하지 않고 빈 폼을 보여 준다). 값 범위 검증은 백엔드가 한다. */
export async function readOneWaySearchParams(params: SearchParams): Promise<InitialSearch<OneWaySearchRequest> | null> {
  const get = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : "";
  };
  const outboundDate = get("outboundDate");
  if (!isDate(outboundDate)) return null;

  const [origin, destination] = await Promise.all([parseLocation(get("origin")), parseLocation(get("destination"))]);
  if (!origin || !destination) return null;

  const count = (key: string, fallback: number) => {
    const value = Number(get(key) || fallback);
    return Number.isInteger(value) ? value : fallback;
  };

  return {
    request: {
      origin: origin.airportCodes,
      destination: destination.airportCodes,
      outboundDate,
      adults: count("adults", 1),
      children: count("children", 0),
      infantsInSeat: count("infantsInSeat", 0),
      infantsOnLap: count("infantsOnLap", 0),
      travelClass: count("travelClass", 1) as TravelClass,
    },
    locations: { origin, destination },
  };
}

export async function readRoundTripSearchParams(params: SearchParams): Promise<InitialSearch<FlightSearchRequest> | null> {
  const returnDate = params.returnDate;
  if (typeof returnDate !== "string" || !isDate(returnDate)) return null;

  const oneWay = await readOneWaySearchParams(params);
  return oneWay && { request: { ...oneWay.request, returnDate }, locations: oneWay.locations };
}

/**
 * `type:code` → 선택지. 백엔드의 정확히 같은 항목 → 복사본 → (도시면) 백엔드의 같은 코드 공항 순서.
 * 마지막 단계는 AI가 넘긴 `CITY:FUK`처럼 공항이 하나뿐인 도시용이다(백엔드 검색 결과에는 그런 도시 행이 없다).
 */
async function parseLocation(value: string): Promise<LocationOption | null> {
  const [type, code = ""] = value.split(":");
  if ((type !== "CITY" && type !== "AIRPORT") || !code) return null;

  const remote = await searchBackend(code);
  return (
    remote.find((option) => option.type === type && option.code === code) ??
    findLocation(type, code) ??
    (type === "CITY" ? remote.find((option) => option.type === "AIRPORT" && option.code === code) : undefined) ??
    null
  );
}

/** 실패·시간 초과면 빈 목록(복사본으로 넘어간다). */
async function searchBackend(keyword: string): Promise<LocationOption[]> {
  const response = await fetchBackend(`/api/v1/locations?keyword=${encodeURIComponent(keyword)}`, {
    method: "GET",
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) return [];
  try {
    const body = (await response.json()) as { data?: LocationOption[] };
    return body.data ?? [];
  } catch {
    return [];
  }
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
