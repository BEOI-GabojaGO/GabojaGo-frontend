import { requestJson } from "@/lib/flight-client";
import type { LocationOption } from "@/lib/flight-types";

// ponytail: 백엔드 V4·V17 시드(GabojaGoBack/.../db/migration/V4__seed_asia_locations.sql, V17__seed_popular_direct_destinations.sql)의 복사본.
// 원본은 백엔드 DB이고 검색·주소 복원·AI 대체 해석은 백엔드(GET /api/v1/locations)를 먼저 쓴다.
// 이 파일은 (1) 백엔드 실패·지연 때 대체, (2) 지역 칩·기본 출발지(인천)·추천 카드처럼 즉시 필요한 값에 쓴다(2026-11-30 결정).
// 백엔드가 도시를 추가해도 화면은 바로 반영되지만, 장애 때도 나오게 하려면 여기에도 추가한다.

type Airport = [code: string, nameKo: string, nameEn: string];
type City = [
  code: string,
  nameKo: string,
  nameEn: string,
  countryNameKo: string,
  sortOrder: number,
  airports: Airport[],
];

const CITIES: City[] = ([
  ["SEL", "서울", "Seoul", "대한민국", 10, [
    ["ICN", "인천 국제공항", "Incheon International Airport"],
    ["GMP", "김포 국제공항", "Gimpo International Airport"],
  ]],
  ["PUS", "부산", "Busan", "대한민국", 110, [["PUS", "김해 국제공항", "Gimhae International Airport"]]],
  ["CJU", "제주", "Jeju", "대한민국", 50, [["CJU", "제주 국제공항", "Jeju International Airport"]]],
  ["TAE", "대구", "Daegu", "대한민국", 120, [["TAE", "대구 국제공항", "Daegu International Airport"]]],
  ["CJJ", "청주", "Cheongju", "대한민국", 130, [["CJJ", "청주 국제공항", "Cheongju International Airport"]]],
  ["MWX", "무안", "Muan", "대한민국", 140, [["MWX", "무안 국제공항", "Muan International Airport"]]],
  ["YNY", "양양", "Yangyang", "대한민국", 150, [["YNY", "양양 국제공항", "Yangyang International Airport"]]],

  ["TYO", "도쿄", "Tokyo", "일본", 20, [
    ["NRT", "나리타 국제공항", "Narita International Airport"],
    ["HND", "하네다 공항", "Haneda Airport"],
  ]],
  ["OSA", "오사카", "Osaka", "일본", 30, [
    ["KIX", "간사이 국제공항", "Kansai International Airport"],
    ["ITM", "이타미 공항", "Osaka Itami Airport"],
  ]],
  ["FUK", "후쿠오카", "Fukuoka", "일본", 40, [["FUK", "후쿠오카 공항", "Fukuoka Airport"]]],
  ["NGO", "나고야", "Nagoya", "일본", 160, [["NGO", "주부 국제공항", "Chubu Centrair International Airport"]]],
  ["SPK", "삿포로", "Sapporo", "일본", 170, [["CTS", "신치토세 공항", "New Chitose Airport"]]],
  ["OKA", "오키나와", "Okinawa", "일본", 180, [["OKA", "나하 공항", "Naha Airport"]]],

  ["BJS", "베이징", "Beijing", "중국", 190, [
    ["PEK", "베이징 서우두 국제공항", "Beijing Capital International Airport"],
    ["PKX", "베이징 다싱 국제공항", "Beijing Daxing International Airport"],
  ]],
  ["SHA", "상하이", "Shanghai", "중국", 90, [
    ["PVG", "상하이 푸둥 국제공항", "Shanghai Pudong International Airport"],
    ["SHA", "상하이 훙차오 국제공항", "Shanghai Hongqiao International Airport"],
  ]],
  ["TAO", "칭다오", "Qingdao", "중국", 200, [["TAO", "칭다오 자오둥 국제공항", "Qingdao Jiaodong International Airport"]]],
  ["CAN", "광저우", "Guangzhou", "중국", 210, [["CAN", "광저우 바이윈 국제공항", "Guangzhou Baiyun International Airport"]]],
  ["SZX", "선전", "Shenzhen", "중국", 220, [["SZX", "선전 바오안 국제공항", "Shenzhen Bao'an International Airport"]]],
  ["SHE", "선양", "Shenyang", "중국", 230, [["SHE", "선양 타오셴 국제공항", "Shenyang Taoxian International Airport"]]],
  ["DLC", "다롄", "Dalian", "중국", 240, [["DLC", "다롄 저우수이쯔 국제공항", "Dalian Zhoushuizi International Airport"]]],
  ["YNJ", "옌지", "Yanji", "중국", 250, [["YNJ", "옌지 차오양촨 국제공항", "Yanji Chaoyangchuan International Airport"]]],

  ["HKG", "홍콩", "Hong Kong", "홍콩", 100, [["HKG", "홍콩 국제공항", "Hong Kong International Airport"]]],
  ["MFM", "마카오", "Macau", "마카오", 260, [["MFM", "마카오 국제공항", "Macau International Airport"]]],

  ["TPE", "타이베이", "Taipei", "대만", 80, [
    ["TPE", "타이완 타오위안 국제공항", "Taiwan Taoyuan International Airport"],
    ["TSA", "타이베이 쑹산 공항", "Taipei Songshan Airport"],
  ]],
  ["KHH", "가오슝", "Kaohsiung", "대만", 270, [["KHH", "가오슝 국제공항", "Kaohsiung International Airport"]]],
  ["RMQ", "타이중", "Taichung", "대만", 280, [["RMQ", "타이중 국제공항", "Taichung International Airport"]]],

  ["ULN", "울란바토르", "Ulaanbaatar", "몽골", 290, [["UBN", "칭기즈칸 국제공항", "Chinggis Khaan International Airport"]]],

  ["BKK", "방콕", "Bangkok", "태국", 60, [
    ["BKK", "수완나품 국제공항", "Suvarnabhumi Airport"],
    ["DMK", "돈므앙 국제공항", "Don Mueang International Airport"],
  ]],
  ["HKT", "푸껫", "Phuket", "태국", 300, [["HKT", "푸껫 국제공항", "Phuket International Airport"]]],
  ["CNX", "치앙마이", "Chiang Mai", "태국", 310, [["CNX", "치앙마이 국제공항", "Chiang Mai International Airport"]]],

  ["SGN", "호찌민", "Ho Chi Minh City", "베트남", 320, [["SGN", "떤선녓 국제공항", "Tan Son Nhat International Airport"]]],
  ["HAN", "하노이", "Hanoi", "베트남", 330, [["HAN", "노이바이 국제공항", "Noi Bai International Airport"]]],
  ["DAD", "다낭", "Da Nang", "베트남", 70, [["DAD", "다낭 국제공항", "Da Nang International Airport"]]],
  ["NHA", "나트랑", "Nha Trang", "베트남", 340, [["CXR", "깜라인 국제공항", "Cam Ranh International Airport"]]],
  ["PQC", "푸꾸옥", "Phu Quoc", "베트남", 350, [["PQC", "푸꾸옥 국제공항", "Phu Quoc International Airport"]]],

  ["MNL", "마닐라", "Manila", "필리핀", 360, [["MNL", "니노이 아키노 국제공항", "Ninoy Aquino International Airport"]]],
  ["CEB", "세부", "Cebu", "필리핀", 370, [["CEB", "막탄 세부 국제공항", "Mactan-Cebu International Airport"]]],
  ["CRK", "클라크", "Clark", "필리핀", 380, [["CRK", "클라크 국제공항", "Clark International Airport"]]],

  ["SIN", "싱가포르", "Singapore", "싱가포르", 390, [["SIN", "싱가포르 창이 공항", "Singapore Changi Airport"]]],

  ["KUL", "쿠알라룸푸르", "Kuala Lumpur", "말레이시아", 400, [["KUL", "쿠알라룸푸르 국제공항", "Kuala Lumpur International Airport"]]],
  ["BKI", "코타키나발루", "Kota Kinabalu", "말레이시아", 410, [["BKI", "코타키나발루 국제공항", "Kota Kinabalu International Airport"]]],

  ["DPS", "발리", "Bali", "인도네시아", 420, [["DPS", "응우라라이 국제공항", "Ngurah Rai International Airport"]]],
  ["JKT", "자카르타", "Jakarta", "인도네시아", 430, [["CGK", "수카르노하타 국제공항", "Soekarno-Hatta International Airport"]]],

  ["VTE", "비엔티안", "Vientiane", "라오스", 440, [["VTE", "왓따이 국제공항", "Wattay International Airport"]]],

  ["DEL", "델리", "Delhi", "인도", 450, [["DEL", "인디라 간디 국제공항", "Indira Gandhi International Airport"]]],

  // 백엔드 V17__seed_popular_direct_destinations.sql과 같은 내용(2026-11-27, 한국 출발 인기 직항 22곳).
  ["UKB", "고베", "Kobe", "일본", 460, [["UKB", "고베 공항", "Kobe Airport"]]],
  ["KMJ", "구마모토", "Kumamoto", "일본", 470, [["KMJ", "구마모토 공항", "Kumamoto Airport"]]],
  ["MYJ", "마쓰야마", "Matsuyama", "일본", 480, [["MYJ", "마쓰야마 공항", "Matsuyama Airport"]]],
  ["TAK", "다카마쓰", "Takamatsu", "일본", 490, [["TAK", "다카마쓰 공항", "Takamatsu Airport"]]],
  ["HIJ", "히로시마", "Hiroshima", "일본", 500, [["HIJ", "히로시마 공항", "Hiroshima Airport"]]],
  ["NGS", "나가사키", "Nagasaki", "일본", 510, [["NGS", "나가사키 공항", "Nagasaki Airport"]]],
  ["KKJ", "기타큐슈", "Kitakyushu", "일본", 520, [["KKJ", "기타큐슈 공항", "Kitakyushu Airport"]]],
  ["FSZ", "시즈오카", "Shizuoka", "일본", 530, [["FSZ", "시즈오카 공항", "Shizuoka Airport"]]],
  ["OIT", "오이타", "Oita", "일본", 540, [["OIT", "오이타 공항", "Oita Airport"]]],

  ["DYG", "장자제", "Zhangjiajie", "중국", 550, [["DYG", "장자제 허화 국제공항", "Zhangjiajie Hehua International Airport"]]],
  ["SIA", "시안", "Xi'an", "중국", 560, [["XIY", "시안 셴양 국제공항", "Xi'an Xianyang International Airport"]]],
  ["HGH", "항저우", "Hangzhou", "중국", 570, [["HGH", "항저우 샤오산 국제공항", "Hangzhou Xiaoshan International Airport"]]],
  ["CTU", "청두", "Chengdu", "중국", 580, [["TFU", "청두 톈푸 국제공항", "Chengdu Tianfu International Airport"]]],
  ["KMG", "쿤밍", "Kunming", "중국", 590, [["KMG", "쿤밍 창수이 국제공항", "Kunming Changshui International Airport"]]],
  ["XMN", "샤먼", "Xiamen", "중국", 600, [["XMN", "샤먼 가오치 국제공항", "Xiamen Gaoqi International Airport"]]],
  ["SYX", "싼야", "Sanya", "중국", 610, [["SYX", "싼야 펑황 국제공항", "Sanya Phoenix International Airport"]]],
  ["KWL", "구이린", "Guilin", "중국", 620, [["KWL", "구이린 량장 국제공항", "Guilin Liangjiang International Airport"]]],
  ["HRB", "하얼빈", "Harbin", "중국", 630, [["HRB", "하얼빈 타이핑 국제공항", "Harbin Taiping International Airport"]]],

  ["GUM", "괌", "Guam", "괌", 640, [["GUM", "안토니오 B. 원 팻 국제공항", "Antonio B. Won Pat International Airport"]]],

  ["SPN", "사이판", "Saipan", "북마리아나 제도", 650, [["SPN", "사이판 국제공항", "Saipan International Airport"]]],

  ["TAG", "보홀", "Bohol", "필리핀", 660, [["TAG", "보홀 팡라오 국제공항", "Bohol-Panglao International Airport"]]],
  ["KLO", "보라카이", "Boracay", "필리핀", 670, [["KLO", "칼리보 국제공항", "Kalibo International Airport"]]],
] satisfies City[]).sort((a, b) => a[4] - b[4]);

const MAX_RESULTS = 10;

/**
 * 백엔드 `LocationService.search`와 같은 규칙: 한글명·영문명·국가명 부분 일치, IATA 코드 완전 일치,
 * 공항이 2개 이상인 도시를 먼저 그다음 공항을, 노출 순서(sortOrder)대로 최대 10건.
 * 선택기가 백엔드 응답 전에 바로 보여 주고, 백엔드가 실패하면 그대로 남는다.
 */
export function searchLocations(keyword: string): LocationOption[] {
  const query = keyword.trim().toLowerCase();
  return query ? candidates(query, false) : [];
}

/**
 * 백엔드 `LocationService.resolve`와 같은 규칙으로 지명 하나를 확정한다(채팅 조건의 "인천"·"오사카" 등).
 * 공항 코드 → 도시 이름 → 공항 이름 → 도시 코드 순으로 정확히 일치하는 것이 하나뿐이면 그것, 아니면 후보가 하나일 때만.
 * 후보가 여럿이거나 없으면 null(추측하지 않는다). 백엔드 실패 때 resolveLocationRemote가 대신 쓴다.
 */
export function resolveLocation(expression: string): LocationOption | null {
  const query = expression.trim().toLowerCase();
  return query ? pickResolved(query, candidates(query, true)) : null;
}

/**
 * resolveLocation과 같은 규칙을 백엔드 검색 결과에 적용한다. 백엔드가 실패하거나 2초를 넘기면 복사본으로 확정한다.
 * 백엔드 검색은 공항이 하나뿐인 도시 행을 싣지 않아 "후쿠오카"는 후쿠오카 공항(AIRPORT:FUK)으로 확정된다(공항 코드는 같다).
 */
export async function resolveLocationRemote(expression: string): Promise<LocationOption | null> {
  const query = expression.trim().toLowerCase();
  if (!query) return null;
  const remote = await fetchLocations(expression.trim(), AbortSignal.timeout(2000)).catch(() => null);
  return remote ? pickResolved(query, remote) : resolveLocation(expression);
}

function pickResolved(query: string, list: LocationOption[]): LocationOption | null {
  const same = (value: string) => value.toLowerCase() === query;
  const rules = [
    list.filter((o) => o.type === "AIRPORT" && same(o.code)),
    list.filter((o) => o.type === "CITY" && (same(o.nameKo) || same(o.nameEn))),
    list.filter((o) => o.type === "AIRPORT" && (same(o.nameKo) || same(o.nameEn))),
    list.filter((o) => o.type === "CITY" && same(o.code)),
    list,
  ];
  const hit = rules.find((rule) => rule.length) ?? [];
  return hit.length === 1 ? hit[0] : null;
}

/** 백엔드 도시·공항 검색 쿼리와 같은 부분 일치. 도시를 먼저, 그다음 공항, 최대 10건. */
function candidates(query: string, includeSingleAirportCities: boolean): LocationOption[] {
  const matches = (code: string, ...names: string[]) =>
    code.toLowerCase() === query || names.some((name) => name.toLowerCase().includes(query));

  const cities = CITIES.filter(
    ([code, nameKo, nameEn, country, , airports]) =>
      (includeSingleAirportCities || airports.length > 1) && matches(code, nameKo, nameEn, country),
  ).map(toCityOption);

  const airports = CITIES.flatMap((city) => {
    const [, cityKo, cityEn, country, , cityAirports] = city;
    return cityAirports
      .filter(([code, nameKo, nameEn]) => matches(code, nameKo, nameEn, cityKo, cityEn, country))
      .map((airport) => toAirportOption(city, airport));
  });

  return [...cities, ...airports].slice(0, MAX_RESULTS);
}

/**
 * 백엔드 도시·공항 검색(GET /api/v1/locations, 브라우저 전용). 실패하면 null이고, 부르는 쪽은 이 파일의 복사본 결과를 그대로 쓴다.
 * 요청이 취소되면(AbortError) 그대로 던진다.
 */
export async function fetchLocations(keyword: string, signal?: AbortSignal): Promise<LocationOption[] | null> {
  const result = await requestJson<LocationOption[]>(`/api/v1/locations?keyword=${encodeURIComponent(keyword)}`, { signal });
  return result.ok ? result.data : null;
}

/** 이름에서 규칙으로 만들기 어려운 공항 약칭(국가명이 들어간 이름 등). */
const SHORT_NAME_OVERRIDES: Record<string, string> = { TPE: "타오위안" };

/**
 * 공항이 2개 이상인 도시의 공항이면 약칭("인천", "간사이"), 아니면 null(도시 이름만 보여 준다).
 * 약칭은 공항 이름에서 끝의 "국제공항"·"공항"과 앞의 도시 이름을 뗀다(붙여 쓰기·띄어 쓰기 모두).
 * ponytail: 도시의 공항 개수는 이 복사본으로 판단한다. 복사본에 없는 새 공항은 null(도시 이름만) — 백엔드가 개수나 약칭을 내려 주면 그걸 쓴다.
 */
export function airportShortName(option: LocationOption): string | null {
  if (option.type !== "AIRPORT") return null;
  const city = CITIES.find(([, , , , , airports]) => airports.some(([code]) => code === option.code));
  if (!city || city[5].length < 2) return null;
  if (SHORT_NAME_OVERRIDES[option.code]) return SHORT_NAME_OVERRIDES[option.code];
  const cityName = option.cityNameKo ?? city[1];
  const short = option.nameKo
    .replace(/\s*(국제)?\s*공항$/, "")
    .replace(new RegExp(`^${cityName}\\s*`), "")
    .trim();
  return short || null;
}

/** 페이지 간에 넘긴 `type:code`(예: `CITY:SEL`, `AIRPORT:ICN`)를 다시 선택지로 바꾼다. */
export function findLocation(type: LocationOption["type"], code: string): LocationOption | null {
  for (const city of CITIES) {
    if (type === "CITY" && city[0] === code) return toCityOption(city);
    const airport = type === "AIRPORT" && city[5].find(([airportCode]) => airportCode === code);
    if (airport) return toAirportOption(city, airport);
  }
  return null;
}

function toCityOption([code, nameKo, nameEn, countryNameKo, , airports]: City): LocationOption {
  return {
    type: "CITY",
    code,
    nameKo,
    nameEn,
    countryNameKo,
    cityNameKo: null,
    airportCodes: airports.map(([airportCode]) => airportCode).join(","),
    airports: airports.map(([airportCode, airportName]) => ({
      code: airportCode,
      nameKo: airportName,
    })),
  };
}

function toAirportOption(
  [, cityNameKo, , countryNameKo]: City,
  [code, nameKo, nameEn]: Airport,
): LocationOption {
  return {
    type: "AIRPORT",
    code,
    nameKo,
    nameEn,
    countryNameKo,
    cityNameKo,
    airportCodes: code,
    airports: null,
  };
}
