import type { LocationOption } from "@/lib/flight-types";
import { airportShortName } from "@/lib/locations";

export const TRAVEL_CLASS_OPTIONS = [
  // 메인 조건 검색(search-panel CABINS)과 같은 이름. 팀 결정으로 "일반석"으로 통일(2026-10-28).
  { value: 1, label: "일반석" },
  { value: 2, label: "프리미엄 일반석" },
  { value: 3, label: "비즈니스석" },
  { value: 4, label: "일등석" },
];

/** 도시 이름. 같은 도시인지 비교하거나 큰 제목("오사카 가는편")에 쓴다. */
export function cityName(option: LocationOption) {
  return option.type === "CITY" ? option.nameKo : (option.cityNameKo ?? option.nameKo);
}

/** 화면 표시용 장소 이름. 공항이 여러 개인 도시의 공항이면 "서울 인천"처럼 약칭을 붙인다(2026-12-01 B안). */
export function placeName(option: LocationOption) {
  const short = airportShortName(option);
  return short ? `${cityName(option)} ${short}` : cityName(option);
}

/** 좁은 자리용 장소 이름. 공항 약칭("인천")이 있으면 그것만, 없으면 도시 이름. */
export function placeShortName(option: LocationOption) {
  return airportShortName(option) ?? cityName(option);
}
