import type { FlightSearchRequest, LocationOption, OneWaySearchRequest, SelectedLocations } from "@/lib/flight-types";

// 메인 화면 조건 검색 → /flights/* 로 검색 조건을 넘기는 쿼리스트링.
// 주소를 다시 읽는 쪽(서버)은 flight-search-params.server.ts. 출발지·도착지는 도시 코드와 공항 코드가 겹칠 수 있어(FUK, OKA 등) `type:code`로 보낸다.

export type InitialSearch<T> = { request: T; locations: SelectedLocations };

const locationKey = (option: LocationOption) => `${option.type}:${option.code}`;

export function toSearchQuery(request: OneWaySearchRequest | FlightSearchRequest, locations: SelectedLocations) {
  const params = new URLSearchParams(
    Object.entries(request).map(([key, value]) => [key, String(value)]),
  );
  params.set("origin", locationKey(locations.origin));
  params.set("destination", locationKey(locations.destination));
  return params.toString();
}
