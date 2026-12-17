/* eslint-disable @next/next/no-img-element -- API의 항공사 로고 URL과 디자인 원본 SVG를 그대로 쓴다. */
// 클라이언트 컴포넌트 전용(React 훅 포함). 서버 컴포넌트에서는 import하지 않는다.
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { airlinesOf, FlightHeart } from "@/components/flight/flight-list-ui";
import { saveSelectedTrip } from "@/components/flight/selected-trip";
import { closeDialogAnimated, Img, isBackdropClick, prefersReducedMotion, useToast } from "@/components/main/main-ui";
import { SiteLoader } from "@/components/site-loader";
import type {
  ChatConditions,
  ChatConfirmation,
  ChatLocationResolution,
  ChatMessageResponse,
  ChatSearchAccepted,
  ChatSearchResult,
  ChatSearchStatus,
  ChatSessionCreated,
  ChatSessionState,
  ChatTripType,
  FlexibleFlightSearchResponse,
} from "@/lib/chat-types";
import { formatMinutes, formatPrice, postJson, requestJson } from "@/lib/flight-client";
import { toSearchQuery } from "@/lib/flight-search-params";
import type { FlightOption, OneWaySearchResponse, RoundTripSearchResponse, TravelClass } from "@/lib/flight-types";
import { resolveLocationRemote } from "@/lib/locations";

const MAX_MESSAGE = 1000;
/** 다이얼로그에는 3장만 보여 준다. "더 많은 항공권 찾기"는 같은 조건으로 조건 검색 화면으로 넘긴다(결정 3.2 (b)). */
const PAGE = 3;
const AI_ANSWER_LINE_START_DELAY = 180;
const AI_ANSWER_LINE_STAGGER = 90;
const AI_ANSWER_LINE_DURATION = 320;

const AI_INLINE_MARKDOWN = /(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w))/g;

/** API 답변의 Markdown을 HTML 삽입 없이 React 노드로 렌더링한다. */
function renderAiInlineMarkdown(value: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const matcher = new RegExp(AI_INLINE_MARKDOWN);
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = matcher.exec(value))) {
    if (match.index > lastIndex) nodes.push(value.slice(lastIndex, match.index));

    const token = match[0];
    const key = `inline-${tokenIndex++}`;
    const link = token.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) {
      nodes.push(
        <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer">
          {renderAiInlineMarkdown(link[1])}
        </a>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{renderAiInlineMarkdown(token.slice(2, -2))}</strong>);
    } else {
      nodes.push(<em key={key}>{renderAiInlineMarkdown(token.slice(1, -1))}</em>);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < value.length) nodes.push(value.slice(lastIndex));
  return nodes;
}

/** 퍼블리싱 원본과 같은 제목·문단·목록 계층을 안전하게 구성한다. */
function answerHeading(turn: Pick<ChatMessageResponse, "intent" | "state" | "missingFields" | "ambiguousFields">) {
  const fields = new Set([...turn.missingFields, ...turn.ambiguousFields]);
  const hasAny = (...names: string[]) => names.some((name) => fields.has(name));

  if (fields.has("origin") && fields.has("destination")) return "출발지와 도착지를 알려주세요";
  if (fields.has("origin")) return "출발지를 알려주세요";
  if (fields.has("destination")) return "도착지를 알려주세요";
  if (hasAny("dateMode", "dateRange", "outboundDate", "returnDate", "travelWindowStart", "travelWindowEnd", "nights", "weekendRule")) {
    return "여행 기간을 확인해 주세요";
  }
  if (hasAny("adults", "children", "infantsInSeat", "infantsOnLap")) return "탑승 인원을 알려주세요";
  if (fields.has("maxBudgetKrw")) return "예산을 알려주세요";
  if (fields.has("tripType")) return "항공권 유형을 알려주세요";
  // 여행 대화는 조건·상태를 바꾸지 않으므로 상태(확인 대기 등)보다 먼저 본다.
  if (turn.intent === "TRAVEL_CHAT") return "여행 정보를 알려드릴게요";
  if (turn.intent === "CONFIRM" || turn.state === "AWAITING_CONFIRMATION") return "검색 조건을 확인했어요";
  if (turn.intent === "FLIGHT_SEARCH" || turn.state === "SEARCHING" || turn.state === "RESULTS") return "항공권 후보를 준비했어요";
  if (turn.intent === "CANCEL") return "검색을 취소했어요";
  if (turn.intent === "UNSUPPORTED") return "지원하지 않는 요청이에요";
  return "여행 조건을 정리했어요";
}

type AiListLine = { indent: number; ordered: boolean; start: number; text: string };

/**
 * 들여쓰기로 목록 계층을 만든다. 가장 얕은 줄이 이 단계의 항목이고, 더 들여쓴 줄은 앞 항목의 하위 목록이 된다.
 * 같은 단계에서 글머리(-·*)와 번호(1.)가 바뀌면 목록을 나눈다.
 */
function renderAiList(lines: AiListLine[], keyPrefix: string, revealLine: () => { className: string; style: CSSProperties }): ReactNode[] {
  const base = Math.min(...lines.map((line) => line.indent));
  const items: { line: AiListLine; children: AiListLine[] }[] = [];
  lines.forEach((line) => {
    if (line.indent <= base || !items.length) items.push({ line, children: [] });
    else items[items.length - 1].children.push(line);
  });

  const lists: ReactNode[] = [];
  for (let start = 0; start < items.length; ) {
    const ordered = items[start].line.ordered;
    let end = start;
    while (end < items.length && items[end].line.ordered === ordered) end++;
    const key = `${keyPrefix}-${start}`;
    const children = items.slice(start, end).map(({ line, children: nested }, index) => {
      const reveal = revealLine();
      return (
        <li key={`${key}-item-${index}`} className={reveal.className} style={reveal.style}>
          {renderAiInlineMarkdown(line.text)}
          {nested.length > 0 && renderAiList(nested, `${key}-item-${index}`, revealLine)}
        </li>
      );
    });
    const first = items[start].line.start;
    lists.push(ordered ? <ol key={key} start={first === 1 ? undefined : first}>{children}</ol> : <ul key={key}>{children}</ul>);
    start = end;
  }
  return lists;
}

function renderAiMarkdown(source: string, fallbackHeading?: string, revealState = { index: 0 }): ReactNode[] {
  const lines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const output: ReactNode[] = [];
  let paragraph: string[] = [];
  let listLines: AiListLine[] = [];
  let quoteLines: string[] = [];
  let blockIndex = 0;
  const revealLine = () => ({
    className: "ai-answer-line",
    style: { animationDelay: `${AI_ANSWER_LINE_START_DELAY + revealState.index++ * AI_ANSWER_LINE_STAGGER}ms` },
  });

  const firstContentLine = lines.find((line) => line.trim())?.trim() ?? "";
  if (fallbackHeading && !/^(#{1,3})\s+.+$/.test(firstContentLine)) {
    output.push(<h4 key={`heading-${blockIndex++}`} {...revealLine()}>{renderAiInlineMarkdown(fallbackHeading)}</h4>);
  }

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.map((line, index) => (
      <span key={`line-${index}`} {...revealLine()}>{renderAiInlineMarkdown(line)}</span>
    ));
    output.push(<p key={`paragraph-${blockIndex++}`}>{content}</p>);
    paragraph = [];
  };

  const closeList = () => {
    if (!listLines.length) return;
    output.push(...renderAiList(listLines, `list-${blockIndex++}`, revealLine));
    listLines = [];
  };

  const flushQuote = () => {
    if (!quoteLines.length) return;
    output.push(<blockquote key={`quote-${blockIndex++}`}>{renderAiMarkdown(quoteLines.join("\n"), undefined, revealState)}</blockquote>);
    quoteLines = [];
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      // 목록은 닫지 않는다. 항목 사이에 빈 줄이 있어도 한 목록으로 묶고, 목록이 아닌 줄이 오면 그때 닫는다.
      flushParagraph();
      flushQuote();
      return;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      closeList();
      quoteLines.push(quote[1]);
      return;
    }

    const thematicBreak = /^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed);
    if (thematicBreak) {
      flushParagraph();
      closeList();
      flushQuote();
      output.push(<hr key={`rule-${blockIndex++}`} {...revealLine()} />);
      return;
    }

    const sectionLabel = trimmed.match(/^([^:：]{2,24})[:：]$/);
    const emphasizedHeading = trimmed.match(/^\*\*([^*\n]{2,24})\*\*$/);
    if (sectionLabel || emphasizedHeading) {
      flushParagraph();
      closeList();
      flushQuote();
      output.push(<h5 key={`section-${blockIndex++}`} {...revealLine()}>{renderAiInlineMarkdown((sectionLabel ?? emphasizedHeading)![1])}</h5>);
      return;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      flushQuote();
      const content = renderAiInlineMarkdown(heading[2]);
      const key = `heading-${blockIndex++}`;
      const reveal = revealLine();
      if (heading[1].length === 1) output.push(<h3 key={key} {...reveal}>{content}</h3>);
      else if (heading[1].length === 2) output.push(<h4 key={key} {...reveal}>{content}</h4>);
      else output.push(<h5 key={key} {...reveal}>{content}</h5>);
      return;
    }

    const unordered = trimmed.match(/^[-*]\s+(.+)$/);
    const ordered = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph();
      flushQuote();
      // 탭은 4칸으로 센다. 들여쓰기 깊이는 같은 목록 안에서 상대적으로만 쓴다.
      const indent = line.match(/^[ \t]*/)![0].replace(/\t/g, "    ").length;
      listLines.push(
        ordered
          ? { indent, ordered: true, start: Number(ordered[1]), text: ordered[2] }
          : { indent, ordered: false, start: 1, text: unordered![1] },
      );
      return;
    }

    flushParagraph();
    closeList();
    flushQuote();
    paragraph.push(trimmed);
  });

  flushParagraph();
  closeList();
  flushQuote();
  return output.length ? output : [<p key="empty" />];
}

function aiAnswerEndDelay(source: string, fallbackHeading?: string) {
  const lines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const firstContentLine = lines.find((line) => line.trim())?.trim() ?? "";
  const fallbackCount = fallbackHeading && !/^(#{1,3})\s+.+$/.test(firstContentLine) ? 1 : 0;
  const lineCount = Math.max(1, fallbackCount + lines.filter((line) => line.trim()).length);
  return AI_ANSWER_LINE_START_DELAY + (lineCount - 1) * AI_ANSWER_LINE_STAGGER + AI_ANSWER_LINE_DURATION;
}

/** resolutions: 검색할 때의 장소 해석 결과. 목록·요약으로 넘길 때 서버가 확정한 장소를 쓴다. */
type SearchView = {
  conditions: ChatConditions;
  resolutions?: ChatLocationResolution[];
  dateMode: "EXACT" | "FLEXIBLE";
  tripType: ChatTripType;
  data: ChatSearchResult;
};

/** 탭 단위로 대화를 이어가려고 세션 ID만 보관한다. 메시지 이력은 서버에도 없어 복원하지 않는다. */
const SESSION_KEY = "gabojago.aiChatSessionId";
const storage = {
  get: () => {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  },
  set: (id: string | null) => {
    try {
      if (id) sessionStorage.setItem(SESSION_KEY, id);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // 저장소를 쓸 수 없으면 새로고침 때 새 대화로 시작한다.
    }
  },
};

/**
 * 상태 GET 간격·횟수 상한(3초 × 60 = 3분). FLEXIBLE은 202 접수 뒤 날짜 후보마다 SerpApi를 불러 오래 걸릴 수 있다.
 * 재POST는 하지 않는다(인계 문서 5절).
 */
const STATUS_POLL_MS = 3000;
const STATUS_POLL_LIMIT = 60;

/** 서버 문구 대신 보여 줄 안내(오류 코드별). 어느 경우든 자동 재시도는 하지 않는다. */
const SEARCH_FAILURES: Record<string, string> = {
  SERPAPI_QUOTA_EXCEEDED: "항공권 검색 한도를 모두 썼어요. 잠시 후 다시 시도해 주세요.",
  FLIGHT_SEARCH_FAILED: "항공권 검색에 실패했어요. 다시 검색하려면 버튼을 눌러 주세요.",
  // 기간 검색 대기열 포화(503). 검색이 접수되지 않았다.
  CHAT_SEARCH_BUSY: "검색 요청이 많아요. 잠시 후 다시 눌러 주세요.",
  // 상태 GET의 FAILED 사유: 서버 재시작으로 중단. 조건은 남아 있어 같은 버튼으로 다시 검색할 수 있다.
  CHAT_SEARCH_INTERRUPTED: "서버가 다시 시작돼 검색이 중단됐어요. 다시 검색해 주세요.",
  // 백엔드는 AI 서버 장애·AI 응답 형식 오류·조건 범위 초과(성인 10명, 0박 등)를 모두 이 코드로 보낸다(2026-12-11 측정, docs/ai-error-check.md).
  // 범위 초과는 다시 보내도 실패하므로 확인할 점을 함께 안내한다. 백엔드가 코드를 나누면 간헐 실패용 문구로 줄인다.
  AI_SERVICE_FAILED: "AI가 조건을 처리하지 못했어요.\n인원(성인 9명·아동/유아 8명까지)이나 숙박(1박 이상)을 확인하고, 문장을 조금 바꿔 다시 보내 주세요.",
  AI_SERVICE_TIMEOUT: "AI 응답이 늦어지고 있어요. 입력한 문장은 그대로 두었으니 잠시 후 다시 보내 주세요.",
  // AI 호출 한도(429, 백엔드 PR #20부터 502 대신 이 코드로 온다).
  AI_RATE_LIMITED: "AI 요청이 잠시 많아요. 입력한 문장은 그대로 두었으니 잠시 후 다시 보내 주세요.",
  // 프록시(backend-proxy.ts)가 백엔드에 닿지 못한 502.
  BACKEND_UNREACHABLE: "서버에 연결하지 못했어요. 입력한 문장은 그대로 두었으니 잠시 후 다시 보내 주세요.",
};

type Failure = { status?: number; code?: string; message: string };

/** 코드별 안내 → 네트워크 끊김(status 0) → 코드 없는 5xx → 서버 문구 순으로 고른다. */
function failureMessage({ status, code, message }: Failure) {
  if (code && SEARCH_FAILURES[code]) return SEARCH_FAILURES[code];
  if (status === 0) return "인터넷 연결을 확인하고 다시 보내 주세요.";
  if (!code && status && status >= 500) return "잠시 문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  return message;
}

/** 화면에는 안내만 보이므로 원인 파악용으로 상태·코드·서버 문구를 콘솔에 남긴다(사용자 결정 2026-12-11). */
function logFailure(action: string, { status, code, message }: Failure) {
  console.warn("[AI 검색 오류]", { action, status, code, message });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 메인 AI 검색(시안 AI Prompt Modal) + 채팅 API. 결정 사항은 docs/AI-SEARCH-DECISIONS.md.
 * 세션은 첫 메시지를 보낼 때 한 번만 만들고, 같은 대화의 메시지는 같은 ID로 보낸다. 자동 재시도는 하지 않는다.
 */
export function useAiSearch({ onConditionsChange }: { onConditionsChange?: (turn: ChatMessageResponse) => void } = {}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropPointerStarted = useRef<boolean | null>(null);
  const sessionId = useRef<string | null>(null);
  /** 이 탭에서 주고받은 대화. 서버는 이력을 돌려주지 않아 화면에만 쌓는다. */
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  /** 응답을 기다리는 내 메시지. 성공해야 기록에 넣어, 실패 후 다시 보내도 말풍선이 겹치지 않는다. */
  const [question, setQuestion] = useState("");
  const [turn, setTurn] = useState<ChatMessageResponse | null>(null);
  const [draft, setDraft] = useState("");
  const [followupError, setFollowupError] = useState(false);
  const [followupErrorLeaving, setFollowupErrorLeaving] = useState(false);
  const [followupErrorNonce, setFollowupErrorNonce] = useState(0);
  const [pending, setPending] = useState(false);
  const [settleScrollSpace, setSettleScrollSpace] = useState(0);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState<SearchView | null>(null);
  /** 세션이 만료돼 새 대화를 시작해야 하는 상태. */
  const [expired, setExpired] = useState(false);
  /** 검색 한도(429)를 넘으면 같은 화면에서 다시 검색하지 않게 확인 버튼을 숨긴다. */
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  /** 새로고침 전 세션을 이어 쓰는 첫 응답에 한 번 안내한다. */
  const [resumed, setResumed] = useState(false);
  /** 방금 도착한 마지막 대화 묶음을 시차를 두고 드러낸다(1105 시안 is-new is-revealing). 다음 메시지를 보낼 때 끈다. */
  const [revealLast, setRevealLast] = useState(false);
  /** 응답이 도착한 뒤 대기 말풍선 자리의 전환을 끝내고 결과를 보여 주기 전까지 잠시 숨긴다. */
  const [revealPending, setRevealPending] = useState(false);
  /** 퍼블리싱 원본처럼 글로우가 시작된 직후 최신 답변 턴을 잠시 숨긴다. */
  const [wakeLast, setWakeLast] = useState(false);
  const { notify, toast } = useToast();
  const router = useRouter();
  const headerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const footerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const missingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const revealTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const followupErrorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const followupErrorExitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingScrollTarget = useRef<number | null>(null);
  const answerArrivalScrollTop = useRef<number | null>(null);
  const followup = useRef<HTMLTextAreaElement>(null);
  const followupForm = useRef<HTMLFormElement>(null);

  function hideFollowupError() {
    clearTimeout(followupErrorTimer.current);
    clearTimeout(followupErrorExitTimer.current);
    followupErrorTimer.current = undefined;
    followupErrorExitTimer.current = undefined;
    setFollowupError(false);
    if (!followupError) {
      setFollowupErrorLeaving(false);
      return;
    }
    setFollowupErrorLeaving(true);
    followupErrorExitTimer.current = setTimeout(() => {
      setFollowupErrorLeaving(false);
      followupErrorExitTimer.current = undefined;
    }, 220);
  }

  function showFollowupError() {
    clearTimeout(followupErrorTimer.current);
    clearTimeout(followupErrorExitTimer.current);
    followupErrorTimer.current = undefined;
    followupErrorExitTimer.current = undefined;
    setFollowupErrorLeaving(false);
    setFollowupError(true);
    setFollowupErrorNonce((nonce) => nonce + 1);
    followupErrorTimer.current = setTimeout(() => {
      followupErrorTimer.current = undefined;
      hideFollowupError();
    }, 5000);
  }

  useEffect(() => () => {
    clearTimeout(followupErrorTimer.current);
    clearTimeout(followupErrorExitTimer.current);
    clearTimeout(headerTimer.current);
    clearTimeout(footerTimer.current);
  }, []);

  useEffect(() => {
    const form = followupForm.current;
    if (!form) return;
    form.classList.remove("is-error");
    if (!followupError) return;
    void form.offsetWidth;
    form.classList.add("is-error");
  }, [followupError, followupErrorNonce]);

  function open() {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    document.documentElement.classList.add("ai-open");
    document.body.classList.add("ai-open");
    // 열 때 제목 → 닫기 → 대화 → 버튼 순으로 떠오른다(시안 playAiDialogEntry, 520ms).
    dialog.classList.add("is-entering");
    setTimeout(() => dialog.classList.remove("is-entering"), 520);
  }

  const close = () => {
    setWakeLast(false);
    return closeDialogAnimated(ref.current, 0);
  };

  /**
   * 답변이 오면 점 말풍선 자리에서 분홍 빛이 번진다(시안 is-waking, 데스크톱만·2초).
   * 말풍선이 사라지기 전에 위치를 잡아 둔다.
   */
  function wake() {
    const dialog = ref.current;
    const bubble = dialog?.querySelector(".ai-thinking")?.getBoundingClientRect();
    if (!dialog || !bubble || prefersReducedMotion() || matchMedia("(max-width: 699px)").matches) {
      setWakeLast(false);
      return;
    }
    setWakeLast(true);
    const box = dialog.getBoundingClientRect();
    dialog.style.setProperty("--ai-wake-x", `${bubble.left - box.left + bubble.width / 2}px`);
    dialog.style.setProperty("--ai-wake-y", `${bubble.top - box.top + bubble.height / 2}px`);
    dialog.classList.remove("is-waking");
    void dialog.offsetWidth;
    dialog.classList.add("is-waking");
    const done = (event: AnimationEvent) => {
      if (event.animationName !== "ai-dialog-wake-opacity") return;
      dialog.classList.remove("is-waking");
      dialog.removeEventListener("animationend", done);
    };
    dialog.addEventListener("animationend", done);
  }

  /** 스크롤 중 하단 검색창을 숨기고, 모바일에서는 헤더도 숨겼다가 멈춘 뒤 다시 보여 준다. */
  function onContentScroll() {
    const header = ref.current?.querySelector(".ai-dialog-header");
    const footer = ref.current?.querySelector(".ai-dialog-footer");
    clearTimeout(headerTimer.current);
    clearTimeout(footerTimer.current);
    const reduced = prefersReducedMotion();
    if (header) {
      if (matchMedia("(max-width: 699px)").matches && !reduced) {
        header.classList.add("is-scroll-hidden");
        headerTimer.current = setTimeout(() => header.classList.remove("is-scroll-hidden"), 400);
      } else {
        header.classList.remove("is-scroll-hidden");
      }
    }
    if (!footer) return;
    if (reduced || footer.contains(document.activeElement)) {
      footer.classList.remove("is-scroll-hidden");
      return;
    }
    footer.classList.add("is-scroll-hidden");
    footerTimer.current = setTimeout(() => footer.classList.remove("is-scroll-hidden"), 400);
  }

  /** 새 대화 요청 중. 버튼 중복 클릭을 막는다. */
  const [resetting, setResetting] = useState(false);

  /**
   * 새 대화 시작: 서버 세션을 초기화(POST .../reset, 기존 세션 종료 + 빈 새 세션 발급)하고 화면의 대화·조건·결과를 비운다.
   * 세션이 없으면(만료로 이미 지웠거나 아직 안 만듦) 화면만 비우고, 서버 세션은 다음 메시지 때 만든다.
   */
  async function resetChat() {
    if (resetting || pending || searching) return;
    clearTimeout(revealTimer.current);
    setRevealPending(false);
    setWakeLast(false);
    const id = sessionId.current;
    if (id) {
      setResetting(true);
      const result = await requestJson<ChatSessionCreated>(`/api/v1/chat-sessions/${encodeURIComponent(id)}/reset`, { method: "POST" });
      setResetting(false);
      if (!result.ok) {
        // 자동 재시도하지 않는다. 대화는 그대로 두고 다시 누르게 한다.
        logFailure("새 대화", result);
        setError(failureMessage(result));
        return;
      }
      sessionId.current = result.data.chatSessionId;
    }
    storage.set(sessionId.current);
    setTurn(null);
    setSearch(null);
    setMessages([]);
    setDraft("");
    setError("");
    setExpired(false);
    setResumed(false);
    setQuotaExceeded(false);
    setRevealLast(false);
    notify("새 대화를 시작했어요.");
  }

  /** 버튼: 지운 대화는 되돌릴 수 없어 한 번 확인한다(시안에 확인 창이 없어 브라우저 기본 창). */
  function confirmReset() {
    if (window.confirm("지금까지의 대화와 조건이 지워져요. 새 대화를 시작할까요?")) void resetChat();
  }

  /** 세션 404는 대화 만료다. 다른 404(검색 기록 없음 등)와 구분한다. */
  function failed(result: Failure, action: string) {
    logFailure(action, result);
    if (result.code === "CHAT_SESSION_NOT_FOUND") {
      sessionId.current = null;
      storage.set(null);
      setExpired(true);
      setError("대화가 만료됐어요. 새 대화를 시작해 주세요.");
      return;
    }
    if (result.code === "SERPAPI_QUOTA_EXCEEDED") setQuotaExceeded(true);
    setError(failureMessage(result));
  }

  /** 메시지 하나를 보낸다. 성공하면 true(추가 입력창 비우기용). 실패하면 입력은 그대로 둔다. */
  async function send(text: string) {
    const message = text.trim();
    if (!message || pending) return false;
    if (message.length > MAX_MESSAGE) {
      setError(`${MAX_MESSAGE.toLocaleString()}자 이내로 입력해 주세요.`);
      return false;
    }

    setQuestion(message);
    setPending(true);
    clearTimeout(revealTimer.current);
    setRevealPending(false);
    setWakeLast(false);
    setRevealLast(false);
    setError("");
    // 만료 뒤 "새 대화 시작"을 누르지 않고 바로 보내도 새 세션으로 이어지므로 만료 표시를 푼다.
    setExpired(false);
    // 이어쓰기 안내는 새로고침 뒤 첫 응답에만 보여 준다.
    setResumed(false);
    let sent = false;
    try {
      if (!sessionId.current) {
        // 새로고침 전 대화가 있으면 이어서 쓴다(서버가 조건·문맥을 갖고 있다).
        const stored = storage.get();
        if (stored) {
          sessionId.current = stored;
          setResumed(true);
        } else {
          const created = await requestJson<ChatSessionCreated>("/api/v1/chat-sessions", { method: "POST" });
          if (!created.ok) {
            failed(created, "세션 생성");
            return false;
          }
          sessionId.current = created.data.chatSessionId;
          storage.set(sessionId.current);
        }
      }
      const result = await postJson<ChatMessageResponse>(`/api/v1/chat-sessions/${encodeURIComponent(sessionId.current)}/messages`, { message });
      if (!result.ok) {
        // 메시지는 자동 재시도하지 않는다(중복 저장·LLM 호출). 입력은 그대로 둔다.
        failed(result, "메시지");
        return false;
      }
      const content = ref.current?.querySelector<HTMLElement>(".ai-dialog-content");
      answerArrivalScrollTop.current = content?.scrollTop ?? null;
      wake();
      setMessages((list) => [...list, { role: "user", text: message }, { role: "ai", turn: result.data }]);
      setRevealPending(true);
      revealTimer.current = setTimeout(() => {
        setRevealPending(false);
        setWakeLast(false);
        setRevealLast(true);
      }, prefersReducedMotion() ? 0 : 300);
      // 여행 대화·지원하지 않는 요청은 조건을 바꾸지 않는다. 빈 모호 항목으로 덮지 않도록 최신 조건 카드·확인 버튼·결과를 그대로 둔다.
      if (changesConditions(result.data)) {
        // conditions는 누적 전체 조건이라 이전 값과 합치지 않고 교체한다. 조건이 바뀌었으니 이전 결과도 지운다.
        setTurn(result.data);
        setSearch(null);
        setQuotaExceeded(false);
        onConditionsChange?.(result.data);
      }
      sent = true;
      return true;
    } finally {
      // 실패하면 보낸 문장을 입력창에 남겨 다시 보낼 수 있게 한다(메인 입력창에서 보낸 경우 포함).
      if (!sent) setDraft((current) => current || message);
      setQuestion("");
      setPending(false);
    }
  }

  // 퍼블리싱 원본처럼 대기 말풍선이 렌더링되는 즉시 사용자 메시지를 상단 기준에 맞춘다.
  useLayoutEffect(() => {
    const content = ref.current?.querySelector<HTMLElement>(".ai-dialog-content");
    const spacer = ref.current?.querySelector<HTMLElement>(".ai-scroll-spacer");
    if (!spacer) return;
    if (!pending) {
      if (!content) return;
      pendingScrollTarget.current = null;
      // 서버 답변이 막 렌더된 프레임에는 spacer를 건드리지 않아 위치 변화를 막는다.
      if (answerArrivalScrollTop.current !== null) {
        answerArrivalScrollTop.current = null;
        return;
      }
      const currentScrollTop = answerArrivalScrollTop.current ?? content.scrollTop;
      answerArrivalScrollTop.current = null;
      spacer.style.removeProperty("height");
      spacer.style.removeProperty("min-height");

      // 답변 렌더링으로 scrollHeight가 줄어들어도 현재 위치가 밀리지 않도록,
      // 기본 하단 여백으로 부족한 만큼만 최소 spacer를 다시 확보한다.
      const contentHeightWithoutSpacer = content.scrollHeight;
      const requiredSpacerHeight = Math.max(0, currentScrollTop + content.clientHeight - contentHeightWithoutSpacer);
      if (requiredSpacerHeight > 0) {
        spacer.style.height = `${requiredSpacerHeight}px`;
        spacer.style.minHeight = `${requiredSpacerHeight}px`;
      }
      // 답변 DOM이 반영되는 같은 레이아웃 단계에서 위치를 복원해 다음 페인트 전에 점프를 막는다.
      content.scrollTop = currentScrollTop;
      return;
    }
    const latestMessage = ref.current?.querySelector<HTMLElement>(".ai-turn.is-thinking .ai-user-message");
    if (!content || !latestMessage) return;
    const contentRect = content.getBoundingClientRect();
    const messageRect = latestMessage.getBoundingClientRect();
    const topOffset = matchMedia("(max-width: 699px)").matches ? 96 : 76;
    const targetTop = Math.max(0, content.scrollTop + messageRect.top - contentRect.top - topOffset);
    const contentHeightWithoutSpacer = content.scrollHeight - spacer.offsetHeight;
    const requiredSpacerHeight = Math.max(0, targetTop + content.clientHeight + 24 - contentHeightWithoutSpacer);
    const startTop = Math.max(0, content.scrollTop + messageRect.bottom - contentRect.bottom);

    // 먼저 새 말풍선이 입력창 위쪽에 보이도록 대화 영역을 하단에 둔다.
    spacer.style.height = `${requiredSpacerHeight}px`;
    spacer.style.minHeight = `${requiredSpacerHeight}px`;
    content.scrollTop = startTop;
    pendingScrollTarget.current = targetTop;
  }, [pending]);

  // 새 답변의 순차 등장 모션이 끝난 뒤에만 spacer를 현재 위치를 수용하는 크기로 정리한다.
  useEffect(() => {
    if (pending || !messages.length) return;
    const timer = setTimeout(() => setSettleScrollSpace((value) => value + 1), 1700);
    return () => clearTimeout(timer);
  }, [messages.length, pending]);

  useLayoutEffect(() => {
    if (!settleScrollSpace) return;
    const content = ref.current?.querySelector<HTMLElement>(".ai-dialog-content");
    const spacer = ref.current?.querySelector<HTMLElement>(".ai-scroll-spacer");
    if (!content || !spacer) return;
    const currentScrollTop = content.scrollTop;
    spacer.style.removeProperty("height");
    spacer.style.removeProperty("min-height");
    const requiredSpacerHeight = Math.max(0, currentScrollTop + content.clientHeight - content.scrollHeight);
    if (requiredSpacerHeight > 0) {
      spacer.style.height = `${requiredSpacerHeight}px`;
      spacer.style.minHeight = `${requiredSpacerHeight}px`;
    }
    content.scrollTop = currentScrollTop;
  }, [settleScrollSpace]);

  // 첫 페인트 이후에만 상단 이동을 시작해 퍼블리싱처럼 하단에서 올라오는 장면을 보여 준다.
  useEffect(() => {
    if (!pending) return;
    const content = ref.current?.querySelector<HTMLElement>(".ai-dialog-content");
    const targetTop = pendingScrollTarget.current;
    if (!content || targetTop === null) return;
    const frame = requestAnimationFrame(() => {
      if (pendingScrollTarget.current !== targetTop) return;
      content.scrollTo({ top: targetTop, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      pendingScrollTarget.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [pending]);

  // 검색 결과가 추가되는 경우에는 결과 목록이 보이도록 기존처럼 대화 하단을 보여 준다.
  useEffect(() => {
    if (!search) return;
    const content = ref.current?.querySelector<HTMLElement>(".ai-dialog-content");
    content?.scrollTo({ top: content.scrollHeight, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [search]);

  /** 확인 버튼: 마지막 응답의 서버 conditionVersion으로 승인한 뒤 검색 POST를 한 번만 보낸다(SerpApi). */
  async function searchFlights() {
    const id = sessionId.current;
    if (!turn || !id || searching) return;
    setSearching(true);
    setError("");
    try {
      const base = `/api/v1/chat-sessions/${encodeURIComponent(id)}`;
      const confirmed = await postJson<ChatConfirmation>(`${base}/confirmation`, { conditionVersion: turn.conditionVersion });
      if (!confirmed.ok) {
        if (confirmed.code === "CHAT_CONDITION_VERSION_CONFLICT") await refreshConditions(base);
        else failed(confirmed, "조건 승인");
        return;
      }
      // 결과에 dateMode가 없을 수 있어 승인한 조건의 dateMode로 구분한다.
      const conditions = turn.conditions ?? {};
      const show = (data: ChatSearchResult) => {
        setSearch({ conditions, resolutions: turn.locationResolutions, dateMode: conditions.dateMode ?? "EXACT", tripType: tripTypeOf(conditions) ?? "ROUND_TRIP", data });
      };
      const result = await requestJson<ChatSearchResult | ChatSearchAccepted>(`${base}/search`, { method: "POST" });
      // FLEXIBLE은 202로 작업만 접수한다(결과 없음). 결과는 상태 GET으로 받는다.
      if (result.ok && result.status === 202) return await checkSearch(base, show);
      if (result.ok) return show(result.data as ChatSearchResult);
      // 응답이 불명확하면(연결 끊김, 검색 실패·진행 중) 다시 POST하지 않고 최신 검색 상태로 확인한다.
      // 대기열 포화(503 BUSY)는 접수 자체가 안 된 것이라 확인할 검색이 없다.
      const unclear = result.status === 0 || result.status >= 500 || result.code === "CHAT_SEARCH_IN_PROGRESS";
      if (unclear && result.code !== "CHAT_SEARCH_BUSY") await checkSearch(base, show);
      else failed(result, "검색");
    } finally {
      setSearching(false);
    }
  }

  /** 승인 409: 서버의 최신 조건·버전으로 바꾸고 사용자가 다시 확인하게 한다(자동 승인하지 않음). */
  async function refreshConditions(base: string) {
    const latest = await requestJson<ChatSessionState>(base);
    if (!latest.ok) return failed(latest, "조건 새로고침");
    const { state, conditions, conditionVersion } = latest.data;
    setTurn((current) => current && { ...current, state, conditions, conditionVersion });
    setError("조건이 바뀌었어요. 최신 조건을 확인하고 다시 눌러 주세요.");
  }

  /** GET .../search로 결과를 확인한다. 진행 중이면 상한까지 기다리고, 다이얼로그를 닫으면 멈춘다. */
  async function checkSearch(base: string, show: (data: ChatSearchResult) => void) {
    for (let attempt = 0; attempt < STATUS_POLL_LIMIT; attempt++) {
      const status = await requestJson<ChatSearchStatus>(`${base}/search`);
      if (!status.ok) {
        if (status.code === "CHAT_SEARCH_NOT_FOUND") setError("검색 기록을 찾을 수 없어요. 다시 검색하려면 버튼을 눌러 주세요.");
        else failed(status, "검색 상태");
        return;
      }
      const job = status.data;
      if (job.status === "COMPLETED" && job.result) return show(job.result);
      if (job.status === "FAILED") return failed({ code: job.failureCode ?? undefined, message: SEARCH_FAILURES.FLIGHT_SEARCH_FAILED }, "검색 작업");
      if (!ref.current?.open) return;
      await wait(STATUS_POLL_MS);
    }
    setError("검색이 오래 걸리고 있어요. 잠시 후 다시 확인해 주세요.");
  }

  /**
   * 채팅 조건 → 항공권 검색 요청. 장소는 서버가 확정한(RESOLVED) 후보를 쓰고(도시면 소속 공항 전체),
   * 해석 결과가 없을 때만(이 필드가 없던 배포본·409 갱신) 지명을 백엔드 검색 후보(실패하면 복사본)로 하나로 확정될 때 쓴다.
   * FLEXIBLE은 날짜가 기간이라 그 카드(없으면 첫 카드, 가장 싼 옵션)의 날짜를 쓴다. 안 되면 안내하고 null.
   */
  async function flightRequest(item?: ResultItem) {
    if (!search || !results) return null;
    const c = search.conditions;
    const [origin, destination] = await Promise.all([
      resolvedPlace(search.resolutions, "origin") ?? resolveLocationRemote(c.origin ?? ""),
      resolvedPlace(search.resolutions, "destination") ?? resolveLocationRemote(c.destination ?? ""),
    ]);
    if (!origin || !destination) {
      setError("출발지/도착지를 항공권 목록에서 찾지 못했어요. 조건 검색에서 직접 골라 주세요.");
      return null;
    }
    const { outboundDate, returnDate } = (item ?? results.items[0])?.dates ?? c;
    const oneWay = search.tripType === "ONE_WAY";
    if (!outboundDate || (!oneWay && !returnDate)) {
      setError("여행 날짜가 정해지지 않아 항공권 목록으로 넘길 수 없어요.");
      return null;
    }
    const request = { origin: origin.airportCodes, destination: destination.airportCodes, outboundDate, ...passengersOf(c) };
    return { oneWay, request, returnDate, locations: { origin, destination } };
  }

  /** 더 많은 항공권: 같은 조건으로 조건 검색(왕복·편도 항공권 목록)으로 넘긴다. 목록 화면이 다시 검색한다(SerpApi 재호출, 팀 결정). */
  async function openFlightList() {
    const target = await flightRequest();
    if (!target) return;
    const { oneWay, request, returnDate, locations } = target;
    const query = toSearchQuery(oneWay ? request : { ...request, returnDate: returnDate! }, locations);
    await close();
    router.push(`${oneWay ? "/flights/one-way" : "/flights/round-trip/step"}?${query}`);
  }

  /** 카드 선택: 왕복·편도 모두 시안의 최종 선택 요약(/flights/round-trip/selected)으로 넘긴다. */
  async function selectTrip(item: ResultItem) {
    const target = await flightRequest(item);
    if (!target) return;
    const saved = saveSelectedTrip({
      searchId: item.searchId,
      outboundId: item.outboundId,
      returnId: item.returnId,
      outbound: item.outbound,
      inbound: item.inbound,
      price: item.price,
      stayMinutes: item.stayMinutes ?? null,
      sameAirline: item.sameAirline ?? null,
      request: item.inbound ? { ...target.request, returnDate: target.returnDate! } : target.request,
      locations: target.locations,
    });
    if (!saved) {
      setError("선택한 항공권을 넘기지 못했어요. 브라우저 저장소 설정을 확인해 주세요.");
      return;
    }
    await close();
    router.push("/flights/round-trip/selected");
  }

  /** 메인 입력창에서 AI 검색을 요청할 때. 다이얼로그를 열고 같은 대화에 이어 보낸다. */
  function ask(text: string) {
    open();
    void send(text);
  }

  /**
   * 추가 입력창 높이를 내용에 맞춘다(최대 160px·모바일 126px, 1111 시안 resizeAiFollowupInput).
   * 한 줄을 넘으면 is-multiline이 되고, 입력칸 아래 끝이 제자리에 있도록 바닥 영역 높이·아래 여백을 맞춘다.
   */
  const resizeFollowup = useCallback((instant = false) => {
    const input = followup.current;
    const form = input?.form;
    const footer = form?.parentElement;
    if (!input || !form || !footer) return;
    const mobile = matchMedia("(max-width: 599px)").matches;
    const previousBottom = form.getBoundingClientRect().bottom;
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight) || 20;
    const maxHeight = mobile ? 126 : 160;
    if (instant) input.style.transition = "none";
    input.style.maxHeight = "none";
    input.style.height = "auto";
    const content = input.scrollHeight;
    input.style.maxHeight = `${maxHeight}px`;
    const target = Math.min(Math.max(content, lineHeight), maxHeight);
    const multiline = target > lineHeight + 1;
    form.classList.toggle("is-multiline", multiline);
    input.style.height = `${target}px`;
    input.style.overflowY = content > target + 1 ? "auto" : "hidden";
    if (multiline) {
      const style = getComputedStyle(footer);
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      footer.style.height = `${Math.max(mobile ? 96 : 112, form.offsetHeight + padding)}px`;
      requestAnimationFrame(() => {
        const delta = form.getBoundingClientRect().bottom - previousBottom;
        if (Math.abs(delta) < 0.5) return;
        footer.style.paddingBottom = `${Math.max(0, (parseFloat(getComputedStyle(footer).paddingBottom) || 0) + delta)}px`;
      });
    } else {
      footer.style.removeProperty("height");
      footer.style.removeProperty("padding-bottom");
    }
    if (instant) requestAnimationFrame(() => input.style.removeProperty("transition"));
  }, []);

  useLayoutEffect(() => resizeFollowup(), [draft, resizeFollowup]);
  useEffect(() => {
    const onResize = () => resizeFollowup(true);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [resizeFollowup]);

  /** 최신 조건 카드에서 빠졌거나 애매한 칸의 글자를 튀어 오르게 한다(1111 시안 highlightMissingAiSummary, 5초 뒤 해제). */
  function highlightMissing(labels: string[]) {
    const summary = ref.current?.querySelector<HTMLElement>(".ai-turn.is-live .ai-trip-summary");
    if (!summary) return null;
    const cells = [...summary.querySelectorAll<HTMLElement>(":scope > div")];
    cells.forEach((cell) => {
      cell.classList.remove("is-missing");
      cell.querySelectorAll<HTMLElement>(":scope > span, :scope > strong").forEach((node) => {
        node.style.removeProperty("animation");
        node.style.removeProperty("animation-delay");
        node.style.removeProperty("transform");
        node.style.removeProperty("opacity");
      });
    });
    // 연달아 눌러도 애니메이션이 다시 돌도록 레이아웃을 한 번 확정한다.
    void summary.offsetWidth;
    const needsDate = labels.includes("여행 기간");
    const needsTripType = labels.includes("왕복 / 편도");
    const needsRoute = labels.some((label) => ["단일 출발지·도착지", "출발지", "도착지", "목적지"].includes(label));
    if (needsDate) cells[0]?.classList.add("is-missing");
    if (needsTripType) cells[2]?.classList.add("is-missing");
    if (needsRoute) cells[4]?.classList.add("is-missing");
    clearTimeout(missingTimer.current);
    missingTimer.current = setTimeout(() => {
      cells.filter((cell) => cell.classList.contains("is-missing")).forEach((cell) => {
        cell.querySelectorAll<HTMLElement>(":scope > span, :scope > strong").forEach((node) => {
          node.style.setProperty("animation", "none");
          node.style.removeProperty("animation-delay");
          node.style.setProperty("transform", "none");
          node.style.setProperty("opacity", "1");
        });
        cell.classList.remove("is-missing");
      });
      missingTimer.current = undefined;
    }, 5000);
    return summary;
  }

  /**
   * 검색 버튼(1111 시안: 비활성도 누를 수 있다).
   * 최신 묶음에서 켜져 있으면 검색. 이전 묶음의 버튼이면 최신 묶음으로 데려간다(켜진 검색 버튼은 깜빡이고, 아니면 빠진 칸 강조).
   * 최신 버튼이 꺼져 있으면 빠진 칸을 강조하고 토스트로 알려 준다.
   */
  function onSearchClick(live: boolean) {
    if (live && canSearch) return void searchFlights();
    const smooth: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
    if (!live) {
      const active = ref.current?.querySelector<HTMLElement>(".ai-turn.is-live .ai-search-flights:not([aria-disabled='true'])");
      if (active) {
        active.scrollIntoView({ behavior: smooth, block: "center" });
        active.classList.remove("is-scroll-target");
        void active.offsetWidth;
        active.classList.add("is-scroll-target");
        setTimeout(() => active.classList.remove("is-scroll-target"), 900);
        return;
      }
      highlightMissing(missing)?.scrollIntoView({ behavior: smooth, block: "center" });
      return;
    }
    highlightMissing(missing);
    notify(missing.length ? `다음 조건을 입력해 주세요.\n${missing.join(" · ")}` : "필수 조건을 입력해 주세요.");
  }

  async function submitFollowup(event: FormEvent) {
    event.preventDefault();
    const query = draft.trim();
    if (!query) {
      showFollowupError();
      followup.current?.focus();
      return;
    }
    hideFollowupError();
    if (await send(draft)) setDraft("");
  }

  const lastCard = messages.findLastIndex(hasCard);
  // 문장(reply)과 관계없이 서버가 계산한 상태로 판단한다. 최종 판단은 서버가 다시 한다.
  const canSearch = turn?.state === "AWAITING_CONFIRMATION" && !turn.missingFields.length && !turn.ambiguousFields.length && !search && !quotaExceeded && !expired;
  const results = search ? resultItems(search) : null;
  // 빠졌거나 애매한 조건이 있으면 검색 버튼을 비활성으로 보여 주고 무엇을 정해야 하는지 알려 준다(1105 시안).
  const missing = turn && !search && !expired && !quotaExceeded ? missingLabels(turn) : [];
  const turns = groupTurns(messages);
  // 버튼 줄·결과는 최신 조건 카드가 있는 묶음에 붙는다. 조건 카드가 아직 없으면 마지막 묶음에.
  const liveTurn = lastCard >= 0 ? turns.findIndex((group) => group.some(({ index }) => index === lastCard)) : turns.length - 1;
  const flightList = results && (
    <div className="ai-flight-list" aria-label="추천 항공권">
      {results.notice && <p className="ai-result-notice">{results.notice}</p>}
      {results.items.slice(0, PAGE).map((item) => (
        <AiFlightCard
          key={item.key}
          item={item}
          onSelect={() => void selectTrip(item)}
          heart={
            <FlightHeart
              className="ai-flight-heart"
              // 편도는 inbound가 없어 그 항공편 하나를 담는다(위시리스트 편도 형식).
              request={{
                ...passengersOf(search!.conditions),
                price: item.price,
                stayMinutes: item.stayMinutes,
                sameAirline: item.sameAirline,
                outbound: item.outbound,
                inbound: item.inbound,
              }}
              notify={notify}
            />
          }
        />
      ))}
    </div>
  );

  /** 묶음 아래 버튼 줄. live: 최신 조건 묶음(실제 상태). 이전 묶음은 그때의 빠진 조건·준비 여부로 모양만 보여 준다. */
  const actions = (live: boolean, labels: string[], ready: boolean, animationDelay = 0) => {
    let itemIndex = 0;
    const itemStyle = () => ({ animationDelay: `${animationDelay + itemIndex++ * 100}ms` });
    return (
    <div className="ai-dialog-actions">
      {labels.length > 0 && (
        <p className="ai-missing-conditions" style={itemStyle()} role={live ? "status" : undefined}>
          {/* 11/23 시안: 한 줄 안내에 빠진 조건만 굵게("를"도 시안 그대로). */}
          항공권을 보려면 <strong>{labels.join(" · ")}</strong>를 입력해 주세요.
        </p>
      )}
      {/* 조건 바꾸기는 아래 입력창으로 한다. 이 버튼은 대화·조건을 모두 비우고 처음부터 시작한다. */}
      <button className="ai-new-chat" style={itemStyle()} type="button" disabled={!messages.length || resetting || pending || searching} onClick={confirmReset}>
        <svg className="ai-action-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M11.25 4.167L15.833 8.75M4.167 15.833L5.139 11.944L13.75 3.333C14.21 2.873 14.956 2.873 15.417 3.333L16.667 4.583C17.127 5.044 17.127 5.79 16.667 6.25L8.056 14.861L4.167 15.833Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="ai-action-label-mobile">새 대화</span>
        <span className="ai-action-label-desktop">새 대화 시작하기</span>
      </button>
      {(ready || labels.length > 0) && (
        <button className="ai-more-flights ai-search-flights" style={itemStyle()} type="button" aria-disabled={!ready} title={ready ? undefined : "필수 조건을 입력해 주세요."} onClick={() => onSearchClick(live)}>
          <span className="search-glyph" aria-hidden="true" />
          <span className="ai-action-label-mobile">항공권 찾기</span>
          <span className="ai-action-label-desktop">이 조건으로 항공권 찾기</span>
        </button>
      )}
      {live && results && (
        <button className="ai-more-flights" style={itemStyle()} type="button" onClick={() => void openFlightList()}>
          <span className="search-glyph ai-action-label-desktop" aria-hidden="true" />
          <svg className="ai-action-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
            <circle cx="8.75" cy="8.75" r="5.583" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12.708 12.708L16.667 16.667" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="ai-action-label-mobile">더 많은 항공권</span>
          <span className="ai-action-label-desktop">더 많은 항공권 찾기</span>
        </button>
      )}
    </div>
    );
  };

  const resumeStatusDelay = (() => {
    if ((!revealPending && !revealLast) || messages.length > 2) return 0;
    const latestMessage = [...(turns.at(-1) ?? [])].reverse().find(({ entry }) => entry.role === "ai");
    if (!latestMessage || latestMessage.entry.role !== "ai") return 0;
    const latestAi = latestMessage.entry;

    const answerEndDelay = aiAnswerEndDelay(latestAi.turn.reply, answerHeading(latestAi.turn));
    const hasLocationPicks = latestMessage.index === lastCard && Boolean(turn?.locationResolutions?.some((resolution) => resolution.status === "AMBIGUOUS"));
    const summaryDelay = answerEndDelay + (hasLocationPicks ? 420 : 0);
    const contentEndDelay = hasCard(latestAi) ? summaryDelay + 870 : hasLocationPicks ? answerEndDelay + 320 : Math.max(320, answerEndDelay);
    const flightStartDelay = contentEndDelay + 100;
    const flightCount = Math.min(results?.items.length ?? 0, PAGE);
    const flightEndDelay = results
      ? flightStartDelay + 320 + Math.max(0, flightCount - 1) * 160 + 420
      : flightStartDelay;
    const actionDelay = flightEndDelay + 100;
    const actionItemCount = (missing.length > 0 ? 1 : 0) + 1 + (canSearch || missing.length > 0 ? 1 : 0) + (results ? 1 : 0);
    return actionDelay + Math.max(0, actionItemCount - 1) * 100 + 400;
  })();

  const dialog = (
    <dialog
      ref={ref}
      className="ai-dialog"
      aria-labelledby="ai-dialog-title"
      onPointerDownCapture={(event) => {
        const dialog = event.currentTarget;
        const bounds = dialog.getBoundingClientRect();
        backdropPointerStarted.current = event.target === dialog && (
          event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom
        );
      }}
      onPointerCancel={() => {
        backdropPointerStarted.current = null;
      }}
      onCancel={(event) => {
        event.preventDefault();
        void close();
      }}
      onClose={() => {
        document.documentElement.classList.remove("ai-open");
        document.body.classList.remove("ai-open");
        clearTimeout(headerTimer.current);
        clearTimeout(footerTimer.current);
        ref.current?.querySelector(".ai-dialog-header")?.classList.remove("is-scroll-hidden");
        ref.current?.querySelector(".ai-dialog-footer")?.classList.remove("is-scroll-hidden");
      }}
      onClick={(event) => {
        const startedOnBackdrop = backdropPointerStarted.current;
        backdropPointerStarted.current = null;
        if (isBackdropClick(event) && startedOnBackdrop !== false && !matchMedia("(max-width: 599px)").matches) void close();
      }}
    >
      <div className="ai-dialog-header">
        <h2 id="ai-dialog-title">AI 항공권 추천</h2>
        <button className="ai-dialog-close" type="button" aria-label="AI 검색 닫기" onClick={() => void close()} />
      </div>
      <div className="ai-dialog-content" onScroll={onContentScroll}>
        <div className="ai-chat-log" aria-live="polite">
          {!messages.length && !pending && (
            <div className="ai-answer">
              <strong>AI 답변</strong>
              <div className="ai-answer-text">
                {renderAiMarkdown("여행 조건을 말씀해 주시면 정리해 드릴게요.", "여행 조건을 알려주세요")}
              </div>
            </div>
          )}
          {/* 질문 하나와 그 답변을 한 묶음(.ai-turn)으로 그린다. 두 번째 묶음부터 위에 구분선이 생긴다. */}
          {turns.map((group, turnIndex) => {
            const live = turnIndex === liveTurn;
            const latest = turnIndex === turns.length - 1;
            const isNew = latest && (revealPending || revealLast);
            const isRevealing = latest && revealLast;
            const isWaking = latest && wakeLast;
            // 이전 조건 카드 묶음은 그때의 응답으로 안내·버튼 모양을 정한다(누르면 최신 묶음으로 데려간다).
            const card = group.find(({ entry }) => hasCard(entry))?.entry;
            const old = !live && card?.role === "ai" ? card.turn : null;
            let contentEndDelay = 0;
            const renderedMessages = group.map(({ entry: message, index }) => {
              if (message.role === "user") {
                contentEndDelay = Math.max(contentEndDelay, 320);
                return (
                  <p key={index} className={`ai-user-message${isEmojiOnly(message.text) ? " is-emoji-only" : ""}`}>
                    {message.text}
                  </p>
                );
              }

              const answerBlocks = renderAiMarkdown(message.turn.reply, answerHeading(message.turn));
              const answerEndDelay = aiAnswerEndDelay(message.turn.reply, answerHeading(message.turn));
              const hasLocationPicks = index === lastCard && Boolean(turn?.locationResolutions?.some((resolution) => resolution.status === "AMBIGUOUS"));
              const locationDelay = answerEndDelay;
              const summaryDelay = answerEndDelay + (hasLocationPicks ? 420 : 0);
              contentEndDelay = Math.max(
                contentEndDelay,
                hasCard(message) ? summaryDelay + 870 : hasLocationPicks ? locationDelay + 320 : answerEndDelay,
              );

              return (
                <Fragment key={index}>
                  <div className="ai-answer">
                    <strong>AI 답변</strong>
                    {/* API 답변은 안전한 React 노드로 Markdown 계층을 렌더링한다. */}
                    <div className="ai-answer-text">{answerBlocks}</div>
                  </div>
                  {/* 장소 후보는 지금 고를 수 있는 마지막 카드에만 보여 준다. */}
                  {index === lastCard && turn && (
                    <LocationChips
                      resolutions={turn.locationResolutions}
                      disabled={pending}
                      animationDelay={locationDelay}
                      onPick={(text) => void send(text)}
                    />
                  )}
                  {/* 답변마다 그때의 조건을 보여 준다(여행 대화 제외). 마지막 카드는 409 갱신을 반영하려고 최신 turn을 쓴다. */}
                  {hasCard(message) && (
                    <TripSummary
                      turn={index === lastCard && turn ? turn : message.turn}
                      animationDelay={summaryDelay}
                    />
                  )}
                </Fragment>
              );
            });
            const flightStartDelay = contentEndDelay + 100;
            const flightCount = Math.min(results?.items.length ?? 0, PAGE);
            const flightEndDelay = live && results
              ? flightStartDelay + 320 + Math.max(0, flightCount - 1) * 160 + 420
              : flightStartDelay;
            const actionDelay = flightEndDelay + 100;
            const sequenceStyle = { "--ai-flight-start-delay": `${flightStartDelay}ms` } as CSSProperties;
            return (
              <div key={turnIndex} style={sequenceStyle} className={`ai-turn${live ? " is-live" : ""}${isNew ? " is-new" : ""}${isWaking ? " is-waking" : ""}${isRevealing ? " is-revealing" : ""}`}>
                {renderedMessages}
                {live && results && flightList}
                {live ? actions(true, missing, canSearch, actionDelay) : old && actions(false, missingLabels(old), readyToSearch(old))}
              </div>
            );
          })}
          {pending && (
            <div className="ai-turn is-thinking">
              <p className={`ai-user-message${isEmojiOnly(question) ? " is-emoji-only" : ""}`}>{question}</p>
              {/* 답변 대기: 점 3개 말풍선(시안 .ai-thinking). ai-pending은 점검 스크립트가 대기 여부를 보는 표시다. */}
              <div className="ai-thinking ai-pending" role="status" aria-label="AI가 답변을 준비하고 있습니다">
                <i aria-hidden="true">
                  <b />
                  <b />
                  <b />
                </i>
              </div>
            </div>
          )}
          {resumed && !pending && (
            <p className="ai-resume-note">
              {["새로고침 전 대화에 이어서 답했어요.", "지난 메시지는 다시 표시되지 않아요."].map((line, index) => (
                <span key={line} style={{ animationDelay: `${resumeStatusDelay + index * 120}ms` }}>{line}</span>
              ))}
            </p>
          )}
          {error && (
            <p key={error} className="ai-error" role="alert">
              {error.split("\n").map((line, index) => (
                <span key={`${index}-${line}`} style={{ animationDelay: `${(resumed && !messages.length ? 520 : 0) + index * 120}ms` }}>{line}</span>
              ))}
              {expired && (
                <button className="ai-restart" style={{ animationDelay: `${(resumed && !messages.length ? 520 : 0) + error.split("\n").length * 120}ms` }} type="button" disabled={resetting} onClick={() => void resetChat()}>
                  새 대화 시작
                </button>
              )}
            </p>
          )}
          <div className="ai-scroll-spacer" aria-hidden="true" />
        </div>
      </div>
      <div className="ai-dialog-footer" onFocusCapture={(event) => {
        clearTimeout(footerTimer.current);
        event.currentTarget.classList.remove("is-scroll-hidden");
      }}>
        <form ref={followupForm} className="ai-followup-form" onSubmit={submitFollowup} noValidate>
          <Img name="imgSparkleIcon.svg" />
          <label className="sr-only" htmlFor="ai-followup-input">
            여행 조건 추가 입력
          </label>
          {/* 여러 줄 입력. 데스크톱 Enter는 보내기·Shift+Enter는 줄바꿈, 모바일 Enter는 줄바꿈(시안). 한글 조합 중 Enter는 무시. */}
          <textarea
            ref={followup}
            id="ai-followup-input"
            rows={1}
            maxLength={MAX_MESSAGE}
            placeholder="여행 조건을 자유롭게 말씀해 주세요."
            aria-describedby="ai-followup-error"
            aria-invalid={followupError}
            value={draft}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              if (value.trim()) hideFollowupError();
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.key !== "Enter" || event.shiftKey || matchMedia("(max-width: 599px)").matches) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
          />
          <button type="submit" aria-label="추가 조건 보내기" aria-disabled={!draft.trim()} disabled={pending}>
            <Img name="imgSendIcon.svg" />
          </button>
          <p key={followupErrorNonce} id="ai-followup-error" className={`ai-followup-error${followupError ? " is-entering" : ""}${followupErrorLeaving ? " is-leaving" : ""}`} role="alert" hidden={!followupError && !followupErrorLeaving}>
            여행 조건을 입력해 주세요.
          </p>
        </form>
      </div>
      {searching && <SiteLoader busy label="항공권을 찾는 중" />}
      {toast}
    </dialog>
  );

  return { ask, dialog };
}

/** 그 응답만으로 검색할 준비가 됐는지(이전 묶음 버튼 모양용). 최신 묶음은 canSearch로 따로 판단한다. */
const readyToSearch = (turn: ChatMessageResponse) => turn.state === "AWAITING_CONFIRMATION" && !turn.missingFields.length && !turn.ambiguousFields.length;

/** 이모지만 쓴 메시지는 크게 보여 준다(1111 시안 isEmojiOnlyMessage). */
function isEmojiOnly(value: string) {
  const compact = value.replace(/[\s\u200d\ufe0f\ufe0e\u20e3]/gu, "");
  if (!compact || /[\p{L}\p{N}]/u.test(compact)) return false;
  return /[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u.test(compact);
}

/** AI 답변 하나는 그때의 응답 전체(조건·누락·애매 항목)를 함께 보관한다. */
type ChatEntry = { role: "user"; text: string } | { role: "ai"; turn: ChatMessageResponse };

/**
 * 조건을 바꿀 수 있는 답변. 여행 대화(TRAVEL_CHAT)·지원하지 않는 요청(UNSUPPORTED)은 서버가 조건·상태·버전을 그대로 두고
 * 모호 항목을 빈 배열로 준다(ChatTurnDecisionMaker.preserve*). 이런 답변은 카드 없이 답변만 보여 준다.
 */
const changesConditions = (turn: ChatMessageResponse) => turn.intent !== "TRAVEL_CHAT" && turn.intent !== "UNSUPPORTED";
const hasCard = (entry: ChatEntry) => entry.role === "ai" && changesConditions(entry.turn);

type SummaryCell = "period" | "passengers" | "tripType" | "budget" | "route" | "style";

/** missingFields·ambiguousFields 항목명 → 조건 카드 칸. 백엔드 ChatTurnDecisionMaker의 항목명 기준. */
const FIELD_CELL: Record<string, SummaryCell> = {
  tripType: "tripType",
  dateMode: "period",
  outboundDate: "period",
  returnDate: "period",
  travelWindowStart: "period",
  travelWindowEnd: "period",
  nights: "period",
  weekendRule: "period",
  adults: "passengers",
  children: "passengers",
  infantsInSeat: "passengers",
  infantsOnLap: "passengers",
  travelClass: "passengers",
  maxBudgetKrw: "budget",
  origin: "route",
  destination: "route",
};

/** 질문(user) 하나와 그 뒤 답변을 한 묶음으로 나눈다. 원래 위치(index)는 마지막 카드 판단에 쓴다. */
function groupTurns(messages: ChatEntry[]) {
  const turns: { entry: ChatEntry; index: number }[][] = [];
  messages.forEach((entry, index) => {
    if (entry.role === "user" || !turns.length) turns.push([]);
    turns.at(-1)!.push({ entry, index });
  });
  return turns;
}

const CELL_LABEL: Record<SummaryCell, string> = { period: "여행 기간", passengers: "탑승객", tripType: "왕복 / 편도", budget: "예산", route: "출발지 / 도착지", style: "여행 스타일" };

/** 빠졌거나 애매한 조건 → 안내에 쓸 이름(중복 없이). 출발지·도착지는 실제로 빠진 쪽만 쓴다. 모르는 항목명은 건너뛴다. */
function missingLabels(turn: Pick<ChatMessageResponse, "missingFields" | "ambiguousFields">) {
  const names = [...turn.missingFields, ...turn.ambiguousFields].map((field) =>
    field === "origin" ? "출발지" : field === "destination" ? "목적지" : FIELD_CELL[field] && CELL_LABEL[FIELD_CELL[field]],
  );
  return [...new Set(names.filter((name): name is string => !!name))];
}

/** 조건 요약 카드. 아직 없거나 애매한 칸은 분홍색으로 강조한다. */
function TripSummary({ turn, animationDelay = 0 }: { turn: Pick<ChatMessageResponse, "conditions" | "missingFields" | "ambiguousFields" | "locationResolutions">; animationDelay?: number }) {
  const c = turn.conditions ?? {};
  const flagged = new Set([...turn.missingFields, ...turn.ambiguousFields].map((field) => FIELD_CELL[field]));
  let cellIndex = 0;
  const cell = (key: SummaryCell, label: string, value: ReactNode) => {
    const index = cellIndex++;
    return (
      <div className={flagged.has(key) ? "is-flagged" : undefined}>
        <span style={{ animationDelay: `${animationDelay + index * 100}ms` }}>{label}</span>
        <strong style={{ animationDelay: `${animationDelay + index * 100 + 50}ms` }}>{value}</strong>
      </div>
    );
  };
  return (
    <section className="ai-trip-summary" aria-label="검색 조건 요약">
      {cell("period", "여행 기간", tripPeriod(c))}
      {cell("passengers", "탑승객", passengers(c))}
      {cell("tripType", "왕복 / 편도", TRIP_LABEL[tripTypeOf(c) ?? "UNKNOWN"])}
      {cell("budget", "예산", c.maxBudgetKrw ? `${formatBudget(c.maxBudgetKrw)} 이하` : "제한 없음")}
      {cell("route", "출발지 / 도착지", `${placeName(turn, "origin", c.origin)} / ${placeName(turn, "destination", c.destination)}`)}
      {/* API에 없는 항목(미연결). */}
      {cell("style", "여행 스타일", "-")}
    </section>
  );
}

/** 서버가 확정한(RESOLVED) 장소는 그 이름으로, 아니면 사용자 표현 그대로 보여 준다. */
function placeName(turn: Pick<ChatMessageResponse, "locationResolutions">, field: ChatLocationResolution["field"], expression?: string) {
  const resolved = resolvedPlace(turn.locationResolutions, field);
  if (!resolved) return expression ?? "미정";
  return resolved.type === "AIRPORT" ? `${resolved.nameKo}(${resolved.code})` : resolved.nameKo;
}

/** 서버가 하나로 확정한 장소(GET /locations와 같은 형태). 없으면 null. */
function resolvedPlace(resolutions: ChatLocationResolution[] | undefined, field: ChatLocationResolution["field"]) {
  return resolutions?.find((r) => r.field === field && r.status === "RESOLVED")?.candidates[0] ?? null;
}

const FIELD_LABEL: Record<ChatLocationResolution["field"], string> = { origin: "출발지", destination: "목적지" };

/** 받침이 있으면 "으로", 없거나 ㄹ 받침이면 "로". 한글이 아니면(영문·코드) "로". */
function toParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "로";
  const final = code % 28;
  return final === 0 || final === 8 ? "로" : "으로";
}

/**
 * 장소 후보 칩(시안 없음, 메인 조건 검색 칩 모양). 후보가 여러 개(AMBIGUOUS)일 때만 보여 주고,
 * 누르면 "출발지는 청주 국제공항으로 할게"를 다음 메시지로 보낸다(서버에 후보 선택 API가 없음).
 * 주변 공항 거리는 직선거리라 이동 시간처럼 표현하지 않는다.
 */
function LocationChips({ resolutions, disabled, animationDelay = 0, onPick }: { resolutions?: ChatLocationResolution[]; disabled: boolean; animationDelay?: number; onPick: (text: string) => void }) {
  const ambiguous = resolutions?.filter((r) => r.status === "AMBIGUOUS") ?? [];
  if (!ambiguous.length) return null;
  return (
    <div className="ai-location-picks" style={{ animationDelay: `${animationDelay}ms` }}>
      {ambiguous.map((r) => {
        const options = r.nearbyAirportCandidates.length
          ? r.nearbyAirportCandidates.map(({ location, straightLineDistanceKm }) => ({ location, note: ` · 직선거리 약 ${straightLineDistanceKm}km` }))
          : r.candidates.map((location) => ({ location, note: "" }));
        return (
          <div key={r.field} className="ai-location-chips" role="group" aria-label={`${FIELD_LABEL[r.field]} 후보`}>
            <span>{FIELD_LABEL[r.field]} 후보</span>
            {options.map(({ location, note }) => (
              <button
                key={location.code}
                type="button"
                disabled={disabled}
                onClick={() => onPick(`${FIELD_LABEL[r.field]}는 ${location.nameKo}${toParticle(location.nameKo)} 할게`)}
              >
                {location.nameKo}({location.code}){note}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

const TRIP_LABEL: Record<ChatTripType | "UNKNOWN", string> = { ONE_WAY: "편도", ROUND_TRIP: "왕복", UNKNOWN: "미정" };

/** 백엔드 ChatTurnDecisionMaker.resolvedTripType과 같다: 값이 없으면 오는 날·박수가 있을 때 왕복으로 본다. */
function tripTypeOf(c: ChatConditions): ChatTripType | null {
  return c.tripType ?? (c.returnDate || c.nights ? "ROUND_TRIP" : null);
}

/** 카드 한 장. 왕복은 조합(가는편·오는편·왕복 총액), 편도는 항공편 하나(편도 요금). */
type ResultItem = {
  key: string;
  /** 판매처 조회(/itineraries)에 쓰는 검색 ID. FLEXIBLE은 옵션마다 다르다. */
  searchId: string;
  outboundId: string;
  /** 왕복 조합의 returnId(가는편마다 새로 매겨짐). 편도는 없음. */
  returnId?: string;
  outbound: FlightOption;
  inbound?: FlightOption;
  price: number | null;
  stayMinutes?: number | null;
  sameAirline?: boolean | null;
  showDate?: boolean;
  /** FLEXIBLE 옵션의 날짜. 조건 검색으로 넘길 때 쓴다. */
  dates?: { outboundDate: string; returnDate: string };
};

/**
 * EXACT 왕복은 combinations, EXACT 편도는 flights, FLEXIBLE은 예산을 적용한 priceSelection.options를 쓴다
 * (원본 results를 최종 목록으로 쓰지 않음). 편도 FLEXIBLE은 백엔드가 지원하지 않는다(409).
 */
function resultItems({ dateMode, tripType, data }: SearchView): { items: ResultItem[]; notice: string } {
  const empty = (noNonstop: boolean, count: number) =>
    noNonstop ? "이 노선에는 직항 항공편이 없어요." : count ? "" : "조건에 맞는 항공권이 없어요.";
  if (dateMode === "FLEXIBLE") {
    const flexible = data as FlexibleFlightSearchResponse;
    const items = flexible.priceSelection.options.map((option) => ({
      key: `${option.searchId}-${option.combination.outboundId}-${option.combination.returnId}`,
      searchId: option.searchId,
      ...pair(option.combination),
      showDate: true,
      dates: { outboundDate: option.outboundDate, returnDate: option.returnDate },
    }));
    const failed = flexible.failedDates.length ? ` 일부 날짜(${flexible.failedDates.length}개)는 조회하지 못했어요.` : "";
    // 최저가는 실제로 찾아본 날짜 후보 중 최저가다(기간 전체의 절대 최저가가 아님).
    const notice = flexible.priceSelection.cheapest ? `찾아본 날짜 중 가격이 낮은 순서예요.${failed}` : `조건에 맞는 추천 결과가 없어요.${failed}`;
    return { items, notice };
  }
  if (tripType === "ONE_WAY") {
    const oneWay = data as OneWaySearchResponse;
    const items = oneWay.flights.map((flight) => ({
      key: `${oneWay.searchId}-${flight.id}`,
      searchId: oneWay.searchId,
      outboundId: flight.id,
      outbound: flight,
      price: flight.price,
    }));
    return { items, notice: empty(oneWay.noNonstopFlight, items.length) };
  }
  const exact = data as RoundTripSearchResponse;
  const items = exact.combinations.map((combination) => ({
    key: `${exact.searchId}-${combination.outboundId}-${combination.returnId}`,
    searchId: exact.searchId,
    ...pair(combination),
  }));
  return { items, notice: empty(exact.noNonstopFlight, items.length) };
}

/** 왕복 조합 → 카드 항목. 가격은 조합 price(왕복 총액)다. */
const pair = (c: RoundTripSearchResponse["combinations"][number]) => ({
  outboundId: c.outboundId,
  returnId: c.returnId,
  outbound: c.outbound,
  inbound: c.inbound,
  price: c.price,
  stayMinutes: c.stayMinutes,
  sameAirline: c.sameAirline,
});

/** 위시리스트에 담을 인원·좌석 등급. 말하지 않은 값은 항공권 검색 기본값(성인 1명, 일반석)이다. */
function passengersOf(c: ChatConditions) {
  return {
    adults: c.adults ?? 1,
    children: c.children ?? 0,
    infantsInSeat: c.infantsInSeat ?? 0,
    infantsOnLap: c.infantsOnLap ?? 0,
    travelClass: (c.travelClass ?? 1) as TravelClass,
  };
}

/**
 * 시안 AI 항공권 카드. 왕복은 가격이 조합 price(왕복 총액)라 가는편·오는편을 편마다 한 줄씩 보여 준다.
 * 편도는 시안처럼 한 줄이고 가격은 편도 요금이다.
 */
function AiFlightCard({ item, heart, onSelect }: { item: ResultItem; heart: ReactNode; onSelect: () => void }) {
  const { outbound, inbound, price, showDate } = item;
  const describe = (label: string, leg: FlightOption) =>
    `${label} ${airlinesOf(leg).join(", ") || "항공사 정보 없음"} ${leg.segments[0]?.departure?.localTime ?? ""} 출발`;
  return (
    <article
      className={`ai-flight-card${inbound ? "" : " is-one-way"}`}
      aria-label={inbound ? `${describe("가는편", outbound)}, ${describe("오는편", inbound)}` : describe("편도", outbound)}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onSelect();
      }}
    >
      <div className="ai-flight-legs">
        <FlightLeg leg={outbound} label={inbound ? "가는편" : "편도"} showDate={showDate} />
        {inbound && <FlightLeg leg={inbound} label="오는편" showDate={showDate} />}
      </div>
      <strong className="ai-flight-price">
        {price == null ? "가격 정보 없음" : `${price.toLocaleString("ko-KR")}원`} <small>{inbound ? "왕복" : "편도"}</small>
      </strong>
      {heart}
    </article>
  );
}

/** 한 편의 로고·항공사·경로. 가는편과 오는편 항공사가 다를 수 있어 편마다 따로 그린다. */
function FlightLeg({ leg, label, showDate }: { leg: FlightOption; label: string; showDate?: boolean }) {
  const first = leg.segments[0];
  const last = leg.segments.at(-1);
  // 편 전체 로고가 비어 있는 응답이 있어 첫 구간 로고로 대신한다.
  const logo = leg.airlineLogo ?? first?.airlineLogo;
  const date = showDate && first?.departure?.localTime ? ` · ${shortDate(first.departure.localTime.slice(0, 10))}` : "";
  return (
    <div className="ai-flight-leg">
      {logo ? <img className="ai-airline-logo" src={logo} width={40} height={40} alt="" /> : <span className="ai-airline-logo" />}
      <div className="ai-airline">
        <strong>{airlinesOf(leg).join(", ") || "항공사 정보 없음"}</strong>
        <small>
          {leg.stops === 0 ? "직항" : `경유 ${leg.stops}회`}
          {date}
        </small>
      </div>
      <div className="ai-flight-route">
        <strong>{first?.departure?.localTime?.slice(11) ?? "-"}</strong>
        <span>
          <img className="ai-route-plane" src="/flight/airplane.svg" alt="" />
          <small>
            {label} · {formatMinutes(leg.totalDurationMinutes)}
          </small>
        </span>
        <strong>{last?.arrival?.localTime?.slice(11) ?? "-"}</strong>
        <small className="ai-origin-code">{first?.departure?.code}</small>
        <small className="ai-destination-code">{last?.arrival?.code}</small>
      </div>
    </div>
  );
}

const shortDate = (value: string) => {
  const [, month, day] = value.split("-").map(Number);
  return `${month}.${day}`;
};

const nightsBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function tripPeriod(c: ChatConditions) {
  if (c.dateMode === "FLEXIBLE" && c.travelWindowStart && c.travelWindowEnd) {
    return `${shortDate(c.travelWindowStart)} ~ ${shortDate(c.travelWindowEnd)} 중${c.nights ? ` ${c.nights}박` : ""}`;
  }
  if (c.outboundDate && c.returnDate) {
    const nights = nightsBetween(c.outboundDate, c.returnDate);
    return `${shortDate(c.outboundDate)} ~ ${shortDate(c.returnDate)} (${nights}박 ${nights + 1}일)`;
  }
  if (c.outboundDate) return `${shortDate(c.outboundDate)} 출발`;
  return "아직 정하지 않았어요";
}

/** 인원을 말하지 않았으면 백엔드 기본값을 쓴다. 값을 추측하지 않고 "기본"으로 표시한다. */
function passengers(c: ChatConditions) {
  const parts = [
    c.adults && `성인 ${c.adults}명`,
    c.children && `소아 ${c.children}명`,
    c.infantsInSeat && `유아(좌석) ${c.infantsInSeat}명`,
    c.infantsOnLap && `유아(무릎) ${c.infantsOnLap}명`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "성인 1명(기본)";
}

const formatBudget = (krw: number) => (krw % 10_000 === 0 ? `${(krw / 10_000).toLocaleString("ko-KR")}만원` : formatPrice(krw));
