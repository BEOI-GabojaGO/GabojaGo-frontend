"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Img, asset, prefersReducedMotion, useInfoDialog } from "@/components/main/main-ui";
import { startRouteTransition } from "@/components/route-transition-loader";
import { COUNTRIES } from "@/lib/explore";
import { toSearchQuery } from "@/lib/flight-search-params";
import type { LocationOption } from "@/lib/flight-types";
import { findLocation } from "@/lib/locations";

// 추천 목록 API(GET /api/v1/destinations/recommendations)는 기획 정리 중이라 디자인 목업의 여행지를 쓴다.
// 가격·별점·찜은 데이터가 없어 뺐다(docs/main-recommendation-open-issues.md).
const TRAVELS: {
  name: string;
  country: string;
  destination: [LocationOption["type"], string];
  nights: number;
  description: string;
  tags: string[];
  image: string;
}[] = [
  { name: "다낭", country: "베트남", destination: ["AIRPORT", "DAD"], nights: 2, description: "아름다운 해변과 맛있는 음식, 가성비 최고의 휴양지", tags: ["해변휴양", "맛집", "가성비"], image: "imgTravelImage.webp" },
  { name: "푸꾸옥", country: "베트남", destination: ["AIRPORT", "PQC"], nights: 3, description: "매혹적인 자연과 자유로운 휴식", tags: ["자연", "휴양", "힐링"], image: "imgTravelImage1.webp" },
  { name: "오키나와", country: "일본", destination: ["AIRPORT", "OKA"], nights: 2, description: "가까운 거리의 이국적인 풍경과 문화", tags: ["가까운 여행", "문화", "쇼핑"], image: "imgTravelImage2.webp" },
  { name: "방콕", country: "태국", destination: ["CITY", "BKK"], nights: 3, description: "활기찬 도시와 전통이 공존하는 매력적인 도시", tags: ["도시 여행", "문화", "가성비"], image: "imgTravelImage3.webp" },
  // 11/23 시안 추가. 메두파루(몰디브, MLE)는 백엔드 공항 시드에 없어 뺐다(AI-CHAT-BACKEND-REQUESTS.md 13번).
  { name: "발리", country: "인도네시아", destination: ["AIRPORT", "DPS"], nights: 3, description: "아름다운 사원과 호수 풍경 속에서 즐기는 여유로운 휴양", tags: ["자연", "문화", "휴양"], image: "imgTravelImage5.webp" },
  { name: "오사카", country: "일본", destination: ["AIRPORT", "KIX"], nights: 2, description: "화려한 거리 풍경과 다채로운 먹거리를 즐기는 도시 여행", tags: ["도시 여행", "맛집", "쇼핑"], image: "imgTravelImage7.webp" },
];

const tripLength = (nights: number) => `${nights}박 ${nights + 1}일`;
const dateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");

/** 서비스 플로우: 인천 출발 → 여행지, 오늘로부터 한 달 뒤 왕복, 성인 1명, 일반석. */
function recommendedSearchUrl({ destination: [type, code], nights }: (typeof TRAVELS)[number]) {
  const origin = findLocation("AIRPORT", "ICN")!;
  const destination = findLocation(type, code)!;
  const today = new Date();
  // ponytail: 1월 31일처럼 다음 달에 같은 날이 없으면 그다음 달 초로 넘어간다. 추천 기준이 정해지면 보정.
  const depart = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const back = new Date(depart.getFullYear(), depart.getMonth(), depart.getDate() + nights);
  const request = {
    origin: origin.airportCodes,
    destination: destination.airportCodes,
    outboundDate: dateKey(depart),
    returnDate: dateKey(back),
    adults: 1,
    children: 0,
    infantsInSeat: 0,
    infantsOnLap: 0,
    travelClass: 1 as const,
  };
  return `/flights/round-trip/step?${toSearchQuery(request, { origin, destination })}`;
}

export function MainCarousels() {
  const router = useRouter();
  const { show, dialog } = useInfoDialog();
  const goToExplore = (href: string) => {
    startRouteTransition();
    router.push(href);
  };

  return (
    <>
      <CarouselSection
        className="destinations"
        titleId="destination-title"
        title="여기 가볼까?"
        itemName="여행지"
        trackClass="travel-track"
        trackLabel="추천 여행지"
        onSeeAll={() => show("추천 여행지", "", TRAVELS.map((t) => `${t.name} · ${t.country} · ${tripLength(t.nights)}`))}
      >
        {TRAVELS.map((t) => (
          // 날짜는 렌더가 아니라 클릭 시점에 계산한다(서버·브라우저 날짜가 다르면 hydration 불일치).
          <button
            className="travel-card"
            type="button"
            key={t.name}
            aria-label={`${t.name} ${tripLength(t.nights)} 왕복 항공권 검색`}
            onClick={() => router.push(recommendedSearchUrl(t))}
          >
            {/* hover 때 이 묶음을 살짝 줄여 사진이 확대돼 보이게 한다(1105 시안). */}
            <span className="travel-card-content">
              <span className="travel-photo">
                <picture>
                  <img src={asset(t.image)} alt={`${t.name} 여행 풍경`} />
                </picture>
                <span className="travel-label">
                  <span className="travel-name">{t.name}</span>
                  <span className="travel-country">{t.country}</span>
                </span>
              </span>
              <span className="travel-details">
                <span className="trip-duration"><Img name="imgCalendarIcon1.svg" />{tripLength(t.nights)}</span>
                <span className="travel-description">{t.description}</span>
                <span className="tags">
                  {t.tags.map((tag) => (
                    <span key={tag}># {tag}</span>
                  ))}
                </span>
              </span>
            </span>
          </button>
        ))}
      </CarouselSection>

      <CarouselSection
        className="countries"
        titleId="country-title"
        title="아시아 국가 둘러보기"
        itemName="국가"
        trackClass="country-track"
        trackLabel="아시아 국가"
        onSeeAll={() => router.push("/explore")}
      >
        {COUNTRIES.map(({ code, nameKo: name, nameEn: en, image }) => (
          <button
            className="country-card"
            type="button"
            key={code}
            aria-label={`${name} 둘러보기`}
            onClick={() => goToExplore(`/explore/${code}`)}
          >
            <span className="country-card-content">
              <picture>
                <img className="desktop-image" src={asset(image)} alt={`${name} 풍경`} />
              </picture>
              <span className="country-label">
                <strong>{name}</strong>
                <small>{en}</small>
              </span>
            </span>
          </button>
        ))}
      </CarouselSection>

      {dialog}
    </>
  );
}

type CarouselSectionProps = {
  className: string;
  titleId: string;
  title: string;
  itemName: string;
  trackClass: string;
  trackLabel: string;
  onSeeAll: () => void;
  children: ReactNode;
};

function CarouselSection({ className, titleId, title, itemName, trackClass, trackLabel, onSeeAll, children }: CarouselSectionProps) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const update = () =>
      setEdges({
        start: element.scrollLeft <= 1,
        end: element.scrollLeft >= element.scrollWidth - element.clientWidth - 1,
      });
    element.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      element.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function scrollByCard(direction: 1 | -1) {
    const element = track.current;
    const card = element?.firstElementChild as HTMLElement | null;
    if (!element || !card) return;
    const gap = parseFloat(getComputedStyle(element).gap) || 0;
    element.scrollBy({ left: direction * (card.offsetWidth + gap), behavior: prefersReducedMotion() ? "instant" : "smooth" });
  }

  return (
    <section className={`${className} carousel-section`} aria-labelledby={titleId}>
      <div className="section-heading">
        <div className="section-title">
          <h2 id={titleId}>{title}</h2>
          <button className="see-all" type="button" onClick={onSeeAll}>
            전체보기<Img name="imgChevronRightIcon1.svg" />
          </button>
        </div>
        <div className="arrows">
          <button className="arrow previous" type="button" aria-label={`이전 ${itemName}`} disabled={edges.start} onClick={() => scrollByCard(-1)}>
            <Img name="imgChevronLeftIcon.svg" />
          </button>
          <button className="arrow next" type="button" aria-label={`다음 ${itemName}`} disabled={edges.end} onClick={() => scrollByCard(1)}>
            <Img name="imgChevronRightIcon.svg" />
          </button>
        </div>
      </div>
      <div ref={track} className={`track ${trackClass}`} tabIndex={0} aria-label={trackLabel}>
        {children}
      </div>
    </section>
  );
}
