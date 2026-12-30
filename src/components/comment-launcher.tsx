"use client";

import { Fragment, type CSSProperties, type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { Img } from "@/components/main/main-ui";

type CommentSort = "newest" | "popular" | "replies";
type CommentView = "list" | "compose";
type CommentIdentity = "anonymous" | "nickname";

type CommentReply = {
  id: string;
  author: string;
  avatar: string;
  date: string;
  message: string;
  likes: number;
  liked?: boolean;
  manageable?: boolean;
};

type DemoComment = {
  id: number;
  author: string;
  avatar: string;
  date: string;
  createdAt: number;
  message: string;
  likes: number;
  replies: number;
  sentiment?: string;
  category?: string;
  defaultLiked?: boolean;
  threadReplies?: CommentReply[];
};

const DEMO_COMMENTS: DemoComment[] = [
  {
    id: 1,
    author: "가보자GO",
    avatar: "/comment/profile-go.jpg",
    date: "3시간 전",
    createdAt: 6,
    message: "예산만 정하고 여행지는 못 골랐는데, 여러 도시를 한 번에 볼 수 있어서 좋았어요.",
    likes: 43,
    replies: 10,
    sentiment: "좋았어요",
    category: "AI 검색·대화",
    defaultLiked: true,
    threadReplies: [
      { id: "example-reply-1", author: "익명", avatar: "/comment/profile-hat.jpg", date: "1시간 전", message: "오! 완전 공감", likes: 7, manageable: true },
      { id: "example-reply-2", author: "익명", avatar: "/comment/profile-ring.jpg", date: "28분 전", message: "그런가...", likes: 7, manageable: true },
    ],
  },
  {
    id: 2,
    author: "준용",
    avatar: "/comment/profile-person.jpg",
    date: "어제 - 12:00",
    createdAt: 5,
    message: "어디 갈지 못 정했는데 여러 곳 추천해줘서 좋네요 ㅎㅎ",
    likes: 31,
    replies: 7,
    sentiment: "좋았어요",
    category: "여행지 추천·정보",
    defaultLiked: true,
    threadReplies: [
      { id: "example-2-reply-1", author: "여행콩", avatar: "/comment/profile-compass.jpg", date: "어제 - 13:10", message: "저도 목적지 못 정하고 예산부터 넣어봤어요. 여러 곳 비교하니 편하더라고요.", likes: 4, manageable: true },
      { id: "example-2-reply-2", author: "소라", avatar: "/comment/profile-sailboat.jpg", date: "어제 - 14:22", message: "오사카랑 다낭 중에 고민할 때 쓰기 괜찮겠네요 ㅎㅎ", likes: 3, manageable: true },
      { id: "example-2-reply-3", author: "익명", avatar: "/comment/profile-hat.jpg", date: "어제 - 15:05", message: "혼자 가는 여행지 추천도 더 보고 싶어요!", likes: 2, manageable: true },
      { id: "example-2-reply-4", author: "민지", avatar: "/comment/profile-location.jpg", date: "어제 - 17:31", message: "날짜 바꿔서 다시 검색해 보세요. 가격 차이도 볼 수 있어요.", likes: 5, manageable: true },
      { id: "example-2-reply-5", author: "도윤", avatar: "/comment/profile-car.jpg", date: "어제 - 19:12", message: "저는 동남아 쪽 후보를 먼저 좁혔어요.", likes: 1, manageable: true },
    ],
  },
  {
    id: 3,
    author: "익명",
    avatar: "/comment/profile-parasol.jpg",
    date: "26.05.01 - 12:00",
    createdAt: 4,
    message: "이거 무슨 사이트임?",
    likes: 6,
    replies: 1,
    threadReplies: [
      { id: "example-3-reply-1", author: "익명", avatar: "/comment/profile-ring.jpg", date: "26.05.01 - 13:20", message: "여행지랑 항공권을 조건에 맞춰 찾아주는 사이트예요.", likes: 2, manageable: true },
    ],
    category: "기타",
  },
  {
    id: 4,
    author: "상희",
    avatar: "/comment/profile-starfish.jpg",
    date: "26.05.01 - 12:00",
    createdAt: 3,
    message: "가족여행으로 검색했는데 추천 결과는 혼자 가기 좋은 곳이 많아요.",
    likes: 76,
    replies: 0,
    sentiment: "아쉬워요",
    category: "여행지 추천·정보",
  },
  {
    id: 5,
    author: "준영",
    avatar: "/comment/profile-luggage.jpg",
    date: "26.05.01 - 12:00",
    createdAt: 2,
    message: "마음에 드는 곳 저장해뒀다가 다시 볼 수 있어서 편해요",
    likes: 45,
    replies: 0,
    sentiment: "좋았어요",
    category: "위시리스트",
  },
  {
    id: 6,
    author: "혁준",
    avatar: "/comment/profile-airplane.jpg",
    date: "26.05.01 - 12:00",
    createdAt: 1,
    message: "여행과 예산 기간을 입력하니 홍콩 항공권을 빠르게 비교해줘서 편했어요. 다만 추천 이유가 조금은 더 자세하면 좋겠습니다.",
    likes: 35,
    replies: 0,
    sentiment: "보통이에요",
    category: "항공권·가격",
  },
];

function CommentLikeIcons() {
  return (
    <>
      <svg className="comment-action-icon comment-like-off-icon" viewBox="0 0 20 20" focusable="false">
        <path d="M6.5 8.5H5a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 5 16.5h1.5v-8Z" />
        <path d="M6.5 8.5h.9c.35 0 .67-.2.83-.51l2.05-4.1c.18-.35.53-.56.91-.56a2 2 0 0 1 1.92 2.59L12.4 8.5H15a1.5 1.5 0 0 1 1.43 1.95l-1.34 4.3a2.1 2.1 0 0 1-2 1.75H6.5" />
      </svg>
      <svg className="comment-action-icon comment-like-on-icon" viewBox="0 0 20 20" focusable="false">
        <path d="M3 10.5V15.5C3 16.327 3.673 17 4.5 17H6V9H4.5C3.673 9 3 9.673 3 10.5ZM16.571 8.815C16.3862 8.56104 16.1436 8.35468 15.8634 8.21297C15.5831 8.07126 15.2731 7.99826 14.959 8H11.526L11.99 5.68C12.0551 5.35496 12.0473 5.01951 11.967 4.69786C11.8868 4.37621 11.7362 4.07638 11.526 3.82C11.3164 3.56318 11.0522 3.35632 10.7526 3.21448C10.453 3.07263 10.1255 2.99936 9.794 3C9.35 3 8.955 3.298 8.843 3.693L8.379 4.979C8.01659 5.98117 7.55497 6.94462 7.001 7.855V17H13.398C13.8247 17.0016 14.2405 16.8659 14.5843 16.6131C14.928 16.3603 15.1814 16.0038 15.307 15.596L16.869 10.596C16.9641 10.2968 16.9867 9.97922 16.9349 9.66955C16.883 9.35988 16.7583 9.06698 16.571 8.815Z" />
      </svg>
    </>
  );
}

function CommentReplyIcon() {
  return (
    <svg className="comment-action-icon comment-reply-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M5.333 4.5h9.334a1.833 1.833 0 0 1 1.833 1.833v6.334a1.833 1.833 0 0 1-1.833 1.833h-2.914l-5.17 3.64V14.5h-1.25A1.833 1.833 0 0 1 3.5 12.667V6.333A1.833 1.833 0 0 1 5.333 4.5Z" />
    </svg>
  );
}

export function CommentLauncher() {
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<CommentView>("list");
  const [sortOrder, setSortOrder] = useState<CommentSort>("newest");
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [isSortRevealing, setIsSortRevealing] = useState(false);
  const [isReturningToList, setIsReturningToList] = useState(false);
  const [isLauncherScrollHidden, setIsLauncherScrollHidden] = useState(false);
  const [likedCommentIds, setLikedCommentIds] = useState<Set<number>>(() => new Set());
  const [likeAnimationId, setLikeAnimationId] = useState<number | null>(null);
  const [likeAnimationMode, setLikeAnimationMode] = useState<"activating" | "animating" | null>(null);
  const [submittedComments, setSubmittedComments] = useState<DemoComment[]>([]);
  const [activeReplyId, setActiveReplyId] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [localReplies, setLocalReplies] = useState<Record<number, CommentReply[]>>({});
  const [likedReplyIds, setLikedReplyIds] = useState<Set<string>>(() => new Set());
  const [likeAnimationReplyId, setLikeAnimationReplyId] = useState<string | null>(null);
  const [likeAnimationReplyMode, setLikeAnimationReplyMode] = useState<"activating" | "animating" | null>(null);
  const [deletedReplyIds, setDeletedReplyIds] = useState<Set<string>>(() => new Set());
  const [editedReplies, setEditedReplies] = useState<Record<string, Partial<CommentReply>>>({});
  const [openMoreReplyId, setOpenMoreReplyId] = useState<string | null>(null);
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [replyError, setReplyError] = useState(false);
  const [expandedCommentIds, setExpandedCommentIds] = useState<Set<number>>(() => new Set([1]));
  const [closingThreadIds, setClosingThreadIds] = useState<Set<number>>(() => new Set());
  const [openMoreMenuId, setOpenMoreMenuId] = useState<number | null>(null);
  const [deletedCommentIds, setDeletedCommentIds] = useState<Set<number>>(() => new Set());
  const [editedComments, setEditedComments] = useState<Record<number, Partial<DemoComment>>>({});
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [isListFooterHidden, setIsListFooterHidden] = useState(false);
  const [isReturnPending, setIsReturnPending] = useState(false);
  const [isComposeFooterHidden, setIsComposeFooterHidden] = useState(false);
  const [identity, setIdentity] = useState<CommentIdentity>("anonymous");
  const [nickname, setNickname] = useState("");
  const [message, setMessage] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [formErrors, setFormErrors] = useState<{ nickname?: string; message?: string }>({});
  const identityRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);
  const sortControlRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const nicknameRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const commentListScrollRef = useRef<HTMLDivElement>(null);
  const commentThreadRefs = useRef(new Map<number, HTMLDivElement>());
  const commentThreadMotions = useRef(new Map<number, Animation>());
  const commentListTrackRef = useRef<HTMLDivElement>(null);
  const commentListThumbRef = useRef<HTMLSpanElement>(null);
  const commentListFooterRef = useRef<HTMLDivElement>(null);
  const commentComposeFooterRef = useRef<HTMLDivElement>(null);
  const replyInputWrapRef = useRef<HTMLDivElement>(null);
  const replyScrollTrackRef = useRef<HTMLSpanElement>(null);
  const replyScrollThumbRef = useRef<HTMLSpanElement>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sortRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const returnRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const likeAnimationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const replyLikeAnimationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listFooterScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composeFooterScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const returnPendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sortMenuOpenRef = useRef(false);
  useEffect(() => {
    sortMenuOpenRef.current = isSortMenuOpen;
  }, [isSortMenuOpen]);
  const comments = [...submittedComments, ...DEMO_COMMENTS]
    .map((comment) => ({ ...comment, ...editedComments[comment.id] }))
    .filter((comment) => !deletedCommentIds.has(comment.id));
  const getVisibleLikes = (comment: DemoComment) =>
    comment.likes + (comment.defaultLiked ? -Number(likedCommentIds.has(comment.id)) : Number(likedCommentIds.has(comment.id)));
  const isCommentLiked = (comment: DemoComment) =>
    comment.defaultLiked ? !likedCommentIds.has(comment.id) : likedCommentIds.has(comment.id);
  const getCommentReplies = (comment: DemoComment) => [
    ...(comment.threadReplies ?? []),
    ...(localReplies[comment.id] ?? []),
  ].map((reply) => ({ ...reply, ...editedReplies[reply.id] })).filter((reply) => !deletedReplyIds.has(reply.id));
  const getReplyCount = (comment: DemoComment) =>
    comment.replies - (comment.threadReplies?.filter((reply) => deletedReplyIds.has(reply.id)).length ?? 0) +
    (localReplies[comment.id]?.filter((reply) => !deletedReplyIds.has(reply.id)).length ?? 0);
  const isReplyLiked = (reply: CommentReply) => reply.liked ? !likedReplyIds.has(reply.id) : likedReplyIds.has(reply.id);
  const getReplyLikes = (reply: CommentReply) => reply.likes + Number(isReplyLiked(reply));
  const sortedComments = [...comments].sort((first, second) => {
    if (sortOrder === "popular") {
      const popularity = getVisibleLikes(second) - getVisibleLikes(first);
      if (popularity !== 0) return popularity;
    }

    if (sortOrder === "replies" && getReplyCount(second) !== getReplyCount(first)) {
      return getReplyCount(second) - getReplyCount(first);
    }

    return second.createdAt - first.createdAt;
  });

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.documentElement.style.overflow;
    const launcherButton = launcherRef.current;
    document.documentElement.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (panelRef.current?.querySelector(".comment-more-control.is-open")) {
          const trigger = panelRef.current.querySelector<HTMLButtonElement>(".comment-more-control.is-open .comment-more");
          setOpenMoreMenuId(null);
          setOpenMoreReplyId(null);
          trigger?.focus();
          return;
        }
        if (sortMenuOpenRef.current) {
          setIsSortMenuOpen(false);
          sortTriggerRef.current?.focus();
          return;
        }
        setIsOpen(false);
        setIsSortMenuOpen(false);
        setActiveReplyId(null);
        return;
      }

      if (event.key === "Tab") {
        const focusableElements = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? []).filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
        if (!focusableElements.length) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        const activeElement = document.activeElement;

        if (event.shiftKey && activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        } else if (!event.shiftKey && activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.documentElement.style.overflow = previousOverflow;
      launcherButton?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    function handleScroll() {
      if (isOpen || document.activeElement === launcherRef.current) return;
      setIsLauncherScrollHidden(true);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        setIsLauncherScrollHidden(false);
        scrollTimerRef.current = null;
      }, 1200);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, [isOpen]);

  useEffect(() => {
    const scrollRegion = commentListScrollRef.current;
    if (!scrollRegion) return;
    const syncScrollbar = () => {
      const track = commentListTrackRef.current;
      const thumb = commentListThumbRef.current;
      if (!track || !thumb) return;
      const canScroll = scrollRegion.scrollHeight > scrollRegion.clientHeight + 1;
      track.classList.toggle("has-scroll", canScroll);
      if (!canScroll) return;
      const trackHeight = track.clientHeight;
      const thumbHeight = Math.min(trackHeight, Math.max(28, trackHeight * scrollRegion.clientHeight / scrollRegion.scrollHeight));
      const offset = (trackHeight - thumbHeight) * scrollRegion.scrollTop / (scrollRegion.scrollHeight - scrollRegion.clientHeight);
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.transform = `translateY(${offset}px)`;
    };
    const observer = new ResizeObserver(syncScrollbar);
    observer.observe(scrollRegion);
    if (scrollRegion.firstElementChild) observer.observe(scrollRegion.firstElementChild);
    const list = scrollRegion.querySelector(".comment-list");
    if (list) observer.observe(list);
    window.addEventListener("resize", syncScrollbar);
    syncScrollbar();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncScrollbar);
    };
  }, [comments.length, isOpen, view]);

  useEffect(() => {
    if (openMoreMenuId === null && openMoreReplyId === null) return;
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest(".comment-more-control")) {
        setOpenMoreMenuId(null);
        setOpenMoreReplyId(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMoreMenuId(null);
        setOpenMoreReplyId(null);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openMoreMenuId, openMoreReplyId]);

  useEffect(() => {
    if (!isSortMenuOpen) return;

    function handleOutsidePointer(event: PointerEvent) {
      if (!sortControlRef.current?.contains(event.target as Node)) {
        setIsSortMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [isSortMenuOpen]);

  useEffect(() => {
    if (!isOpen || view !== "compose") return;
    const toggle = identityRef.current;
    if (!toggle) return;

    const syncIndicator = () => {
      const selected = toggle.querySelector<HTMLInputElement>("input:checked")?.closest("label");
      if (!selected || !selected.offsetWidth) return;
      toggle.style.setProperty("--identity-width", `${selected.offsetWidth}px`);
      toggle.style.setProperty("--identity-offset", `${selected.offsetLeft - 2}px`);
    };

    const observer = new ResizeObserver(syncIndicator);
    toggle.querySelectorAll("label").forEach((label) => observer.observe(label));
    syncIndicator();
    return () => observer.disconnect();
  }, [identity, isOpen, view]);

  useEffect(() => {
    if (isOpen && activeReplyId !== null) replyInputRef.current?.focus();
  }, [activeReplyId, isOpen]);

  useLayoutEffect(() => {
    if (activeReplyId === null) return;
    syncReplyScroll();
  }, [activeReplyId, replyDraft]);

  function resetCommentMessageHeight() {
    const messageBox = messageRef.current?.closest(".comment-message-box") as HTMLElement | null;
    if (!messageBox) return;

    const currentHeight = messageBox.getBoundingClientRect().height;
    const defaultHeight = 240;
    if (Math.abs(currentHeight - defaultHeight) < 1) return;

    messageBox.style.height = `${currentHeight}px`;
    void messageBox.offsetHeight;
    messageBox.style.height = `${defaultHeight}px`;
  }

  function resetComposer() {
    resetCommentMessageHeight();
    setIdentity("anonymous");
    setNickname("");
    setMessage("");
    setSentiment("");
    setFormErrors({});
  }

  function returnToList() {
    resetComposer();
    resetComposeFooterMotion();
    setIsListFooterHidden(false);
    if (listFooterScrollTimerRef.current) clearTimeout(listFooterScrollTimerRef.current);
    setEditingCommentId(null);
    setEditingReplyId(null);
    setActiveReplyId(null);
    setView("list");
    setFormErrors({});
    setIsReturningToList(true);
    setIsReturnPending(true);
    if (returnPendingTimerRef.current) clearTimeout(returnPendingTimerRef.current);
    returnPendingTimerRef.current = setTimeout(() => setIsReturnPending(false), 400);
    if (returnRevealTimerRef.current) clearTimeout(returnRevealTimerRef.current);
    returnRevealTimerRef.current = setTimeout(() => setIsReturningToList(false), 950);
  }

  function showListAfterSubmit() {
    setView("list");
    setIsReturningToList(true);
    setIsReturnPending(true);
    if (returnPendingTimerRef.current) clearTimeout(returnPendingTimerRef.current);
    returnPendingTimerRef.current = setTimeout(() => setIsReturnPending(false), 400);
    if (returnRevealTimerRef.current) clearTimeout(returnRevealTimerRef.current);
    returnRevealTimerRef.current = setTimeout(() => setIsReturningToList(false), 950);
    requestAnimationFrame(() => {
      if (commentListScrollRef.current) commentListScrollRef.current.scrollTop = 0;
    });
  }

  function selectSortOrder(nextSort: CommentSort) {
    const didChange = nextSort !== sortOrder;
    setSortOrder(nextSort);
    setIsSortMenuOpen(false);
    sortTriggerRef.current?.focus();
    if (!didChange) return;

    setIsSortRevealing(true);
    if (sortRevealTimerRef.current) clearTimeout(sortRevealTimerRef.current);
    sortRevealTimerRef.current = setTimeout(() => setIsSortRevealing(false), 1200);
  }

  function toggleLike(commentId: number) {
    const comment = comments.find((entry) => entry.id === commentId);
    const wasLiked = comment ? isCommentLiked(comment) : likedCommentIds.has(commentId);
    setLikedCommentIds((current) => {
      const next = new Set(current);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });

    setLikeAnimationId(commentId);
    setLikeAnimationMode(wasLiked ? "animating" : "activating");
    if (likeAnimationTimerRef.current) clearTimeout(likeAnimationTimerRef.current);
    likeAnimationTimerRef.current = setTimeout(() => {
      setLikeAnimationId(null);
      setLikeAnimationMode(null);
    }, 520);
  }

  function handleCommentListScroll() {
    setOpenMoreMenuId(null);
    setOpenMoreReplyId(null);
    const scrollRegion = commentListScrollRef.current;
    const track = commentListTrackRef.current;
    const thumb = commentListThumbRef.current;
    if (scrollRegion && track && thumb) {
      const canScroll = scrollRegion.scrollHeight > scrollRegion.clientHeight + 1;
      track.classList.toggle("has-scroll", canScroll);
      if (canScroll) {
        const trackHeight = track.clientHeight;
        const thumbHeight = Math.min(trackHeight, Math.max(28, trackHeight * scrollRegion.clientHeight / scrollRegion.scrollHeight));
        const offset = (trackHeight - thumbHeight) * scrollRegion.scrollTop / (scrollRegion.scrollHeight - scrollRegion.clientHeight);
        thumb.style.height = `${thumbHeight}px`;
        thumb.style.transform = `translateY(${offset}px)`;
      }
    }
    const activeElement = document.activeElement;
    const focused = Boolean(activeElement instanceof HTMLElement && commentListFooterRef.current?.contains(activeElement) && activeElement.matches(":focus-visible"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || focused) {
      setIsListFooterHidden(false);
      return;
    }
    setIsListFooterHidden(true);
    if (listFooterScrollTimerRef.current) clearTimeout(listFooterScrollTimerRef.current);
    listFooterScrollTimerRef.current = setTimeout(() => setIsListFooterHidden(false), 1200);
  }

  function handleComposeScroll() {
    const activeElement = document.activeElement;
    const focused = Boolean(activeElement instanceof HTMLElement && commentComposeFooterRef.current?.contains(activeElement) && activeElement.matches(":focus-visible"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || focused) {
      setIsComposeFooterHidden(false);
      return;
    }
    setIsComposeFooterHidden(true);
    if (composeFooterScrollTimerRef.current) clearTimeout(composeFooterScrollTimerRef.current);
    composeFooterScrollTimerRef.current = setTimeout(() => setIsComposeFooterHidden(false), 400);
  }

  function resetComposeFooterMotion() {
    if (composeFooterScrollTimerRef.current) clearTimeout(composeFooterScrollTimerRef.current);
    setIsComposeFooterHidden(false);
  }

  function toggleReply(commentId: number) {
    setEditingReplyId(null);
    setReplyError(false);
    setActiveReplyId((current) => (current === commentId ? null : commentId));
    setExpandedCommentIds((current) => new Set(current).add(commentId));
    setReplyDraft("");
  }

  function animateCommentThread(
    commentId: number,
    opening: boolean,
    startHeight = 0,
    startVisual: { opacity: string; transform: string; marginTop: string } | null = null,
  ) {
    const thread = commentThreadRefs.current.get(commentId);
    if (!thread) return;

    const toggle = thread.closest(".comment-item")?.querySelector<HTMLElement>(".comment-reply-count-chevron");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof thread.animate !== "function") {
      if (!opening) {
        setExpandedCommentIds((current) => {
          const next = new Set(current);
          next.delete(commentId);
          return next;
        });
        setClosingThreadIds((current) => {
          const next = new Set(current);
          next.delete(commentId);
          return next;
        });
      }
      return;
    }

    const fullHeight = thread.getBoundingClientRect().height;
    const from = opening ? startHeight : startHeight || fullHeight;
    const to = opening ? fullHeight : 0;
    thread.style.overflow = "hidden";
    const parentGap = Number.parseFloat(getComputedStyle(thread.parentElement!).rowGap) || 0;
    const visual = startVisual ?? {
      opacity: getComputedStyle(thread).opacity,
      transform: getComputedStyle(thread).transform,
      marginTop: getComputedStyle(thread).marginTop,
    };
    const frames: Keyframe[] = opening
      ? [
          { height: `${from}px`, opacity: from === 0 ? 0 : 1, transform: "translateY(-6px)" },
          { height: `${to}px`, opacity: 1, transform: "translateY(0)" },
        ]
      : [
          { height: `${from}px`, opacity: visual.opacity, transform: visual.transform, marginTop: visual.marginTop },
          { offset: 0.72, opacity: 0 },
          { height: "0px", opacity: 0, transform: "translateY(-4px)", marginTop: `${-parentGap}px` },
        ];
    const motion = thread.animate(frames, {
      duration: 320,
      easing: opening ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.4,0,.2,1)",
      fill: opening ? "none" : "forwards",
    });
    commentThreadMotions.current.set(commentId, motion);
    motion.finished.then(() => {
      if (commentThreadMotions.current.get(commentId) !== motion) return;
      commentThreadMotions.current.delete(commentId);
      if (opening) {
        thread.style.removeProperty("overflow");
      } else {
        setExpandedCommentIds((current) => {
          const next = new Set(current);
          next.delete(commentId);
          return next;
        });
        setClosingThreadIds((current) => {
          const next = new Set(current);
          next.delete(commentId);
          return next;
        });
      }
    }).catch(() => {});
    toggle?.animate(
      [
        { transform: `rotate(${opening ? 0 : 180}deg)` },
        { transform: `rotate(${opening ? 180 : 0}deg)` },
      ],
      { duration: 280, easing: "cubic-bezier(.22,1,.36,1)" },
    );
  }

  function toggleThread(commentId: number) {
    const isClosing = closingThreadIds.has(commentId);
    const isOpen = expandedCommentIds.has(commentId) && !isClosing;
    const thread = commentThreadRefs.current.get(commentId);

    if (isOpen && activeReplyId === commentId) {
      setActiveReplyId(null);
      setReplyDraft("");
      setEditingReplyId(null);
    }

    if (isOpen && !thread) {
      setExpandedCommentIds((current) => {
        const next = new Set(current);
        next.delete(commentId);
        return next;
      });
      return;
    }

    if (thread) {
      const previousMotion = commentThreadMotions.current.get(commentId);
      const startHeight = thread.getBoundingClientRect().height;
      const computed = getComputedStyle(thread);
      const startVisual = {
        opacity: computed.opacity,
        transform: computed.transform,
        marginTop: computed.marginTop,
      };
      previousMotion?.cancel();
      commentThreadMotions.current.delete(commentId);

      if (isOpen) {
        setClosingThreadIds((current) => new Set(current).add(commentId));
        animateCommentThread(commentId, false, startHeight, startVisual);
      } else {
        setClosingThreadIds((current) => {
          const next = new Set(current);
          next.delete(commentId);
          return next;
        });
        requestAnimationFrame(() => animateCommentThread(commentId, true, startHeight));
      }
      return;
    }

    setExpandedCommentIds((current) => new Set(current).add(commentId));
    requestAnimationFrame(() => animateCommentThread(commentId, true, 0));
  }

  function syncReplyScroll() {
    const field = replyInputRef.current;
    const wrap = replyInputWrapRef.current;
    const track = replyScrollTrackRef.current;
    const thumb = replyScrollThumbRef.current;
    if (!field || !wrap || !track || !thumb) return;
    field.style.height = "44px";
    const scrollable = field.scrollHeight > field.clientHeight + 1;
    field.style.overflowY = scrollable ? "auto" : "hidden";
    wrap.classList.toggle("has-reply-scroll", scrollable);
    if (!scrollable) return;
    const trackHeight = track.clientHeight;
    const thumbHeight = Math.min(trackHeight, Math.max(18, trackHeight * field.clientHeight / field.scrollHeight));
    const offset = (trackHeight - thumbHeight) * field.scrollTop / (field.scrollHeight - field.clientHeight);
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${offset}px)`;
  }

  function handleCommentMenu(comment: DemoComment, action: "edit" | "delete") {
    setOpenMoreMenuId(null);
    if (action === "delete") {
      if (!window.confirm("댓글을 삭제할까요?")) return;
      setDeletedCommentIds((current) => new Set(current).add(comment.id));
      return;
    }
    setEditingCommentId(comment.id);
    setIdentity("nickname");
    setNickname(comment.author);
    setMessage(comment.message);
    setSentiment(comment.sentiment ?? "");
    setFormErrors({});
    openComposer(true);
  }

  function submitReply(commentId: number) {
    const trimmedReply = replyDraft.trim();
    if (!trimmedReply) {
      setReplyError(true);
      replyInputRef.current?.focus();
      return;
    }
    if (editingReplyId) {
      setEditedReplies((current) => ({
        ...current,
        [editingReplyId]: { message: trimmedReply },
      }));
    } else {
      setLocalReplies((current) => ({
        ...current,
        [commentId]: [...(current[commentId] ?? []), {
          id: `reply-${Date.now()}`,
          author: "익명",
          avatar: "/comment/profile-person.jpg",
          date: "방금 전",
          message: trimmedReply,
          likes: 0,
          manageable: true,
        }],
      }));
    }
    setReplyDraft("");
    setReplyError(false);
    setEditingReplyId(null);
    setActiveReplyId(null);
  }

  function toggleReplyLike(reply: CommentReply) {
    const wasLiked = isReplyLiked(reply);
    setLikedReplyIds((current) => {
      const next = new Set(current);
      if (next.has(reply.id)) next.delete(reply.id);
      else next.add(reply.id);
      return next;
    });
    setLikeAnimationReplyId(reply.id);
    setLikeAnimationReplyMode(wasLiked ? "animating" : "activating");
    if (replyLikeAnimationTimerRef.current) clearTimeout(replyLikeAnimationTimerRef.current);
    replyLikeAnimationTimerRef.current = setTimeout(() => {
      setLikeAnimationReplyId(null);
      setLikeAnimationReplyMode(null);
    }, 520);
  }

  function handleReplyMenu(reply: CommentReply, parentId: number, action: "edit" | "delete") {
    setOpenMoreReplyId(null);
    if (action === "delete") {
      if (!window.confirm("답글을 삭제할까요?")) return;
      setDeletedReplyIds((current) => new Set(current).add(reply.id));
      return;
    }
    setEditingReplyId(reply.id);
    setActiveReplyId(parentId);
    setExpandedCommentIds((current) => new Set(current).add(parentId));
    setReplyDraft(reply.message);
    setReplyError(false);
    requestAnimationFrame(() => replyInputRef.current?.focus({ preventScroll: true }));
  }

  function openPanel() {
    setEditingCommentId(null);
    setEditingReplyId(null);
    setView("list");
    setIsReturningToList(false);
    setIsReturnPending(false);
    setIsListFooterHidden(false);
    setIsOpen(true);
  }

  function openComposer(preserveDraft = false) {
    if (!preserveDraft) resetComposer();
    if (listFooterScrollTimerRef.current) clearTimeout(listFooterScrollTimerRef.current);
    setIsListFooterHidden(false);
    setIsReturnPending(false);
    setIsReturningToList(false);
    setIsComposeFooterHidden(false);
    setView("compose");
  }

  function closePanel() {
    setIsOpen(false);
    setIsSortMenuOpen(false);
    setOpenMoreMenuId(null);
    setOpenMoreReplyId(null);
    setActiveReplyId(null);
    setEditingCommentId(null);
    setEditingReplyId(null);
    setIsListFooterHidden(false);
    setIsComposeFooterHidden(false);
    if (listFooterScrollTimerRef.current) clearTimeout(listFooterScrollTimerRef.current);
    if (composeFooterScrollTimerRef.current) clearTimeout(composeFooterScrollTimerRef.current);
    if (returnPendingTimerRef.current) clearTimeout(returnPendingTimerRef.current);
    setIsReturnPending(false);
  }

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedMessage = message.trim();
    const trimmedNickname = nickname.trim();

    const missingNickname = identity === "nickname" && !trimmedNickname;
    const missingMessage = !trimmedMessage;
    if (missingNickname || missingMessage) {
      setFormErrors({
        nickname: missingNickname ? "닉네임을 입력해 주세요." : undefined,
        message: missingMessage ? "의견을 입력해 주세요." : undefined,
      });
      if (missingNickname) nicknameRef.current?.focus();
      else messageRef.current?.focus();
      return;
    }

    if (editingCommentId !== null) {
      setEditedComments((current) => ({
        ...current,
        [editingCommentId]: {
          author: identity === "nickname" ? trimmedNickname : "익명",
          message: trimmedMessage,
          sentiment: sentiment || undefined,
        },
      }));
      setEditingCommentId(null);
      setSortOrder("newest");
      resetComposer();
      showListAfterSubmit();
      return;
    }

    setSubmittedComments((current) => [
      {
        id: Date.now(),
        author: identity === "nickname" ? trimmedNickname : "익명",
        avatar: "/comment/profile-person.jpg",
        date: "방금 전",
        createdAt: Date.now(),
        message: trimmedMessage,
        likes: 0,
        replies: 0,
        sentiment: sentiment || undefined,
      },
      ...current,
    ]);
    setSortOrder("newest");
    resetComposer();
    showListAfterSubmit();
  }

  return (
    <>
      <button
        ref={launcherRef}
        className={`comment-launcher${isLauncherScrollHidden ? " is-scroll-hidden" : ""}`}
        type="button"
        aria-label="코멘트 열기"
        aria-haspopup="dialog"
        aria-controls="comment-panel"
        aria-expanded={isOpen}
        onClick={openPanel}
      >
        <svg className="comment-launcher-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 10.667c0 1.208-.402 2.324-1.205 3.349-.804 1.024-1.895 1.833-3.275 2.427-1.38.594-2.886.89-4.52.89-.469 0-.954-.027-1.456-.083-1.326 1.216-2.866 2.056-4.62 2.52-.329.098-.71.174-1.146.23-.114.014-.216-.017-.307-.093-.09-.077-.149-.177-.176-.302v-.01c-.02-.029-.022-.07-.005-.125.016-.056.023-.09.02-.104-.004-.014.011-.048.045-.1l.06-.094.07-.089.08-.094.312-.36c.16-.184.277-.316.347-.396.07-.08.174-.217.311-.411.137-.195.247-.372.327-.532.08-.16.17-.365.27-.615.1-.25.187-.514.26-.791C5.344 15.267 4.515 14.503 3.91 13.594 3.303 12.684 3 11.709 3 10.667c0-.903.238-1.765.713-2.589.475-.823 1.115-1.533 1.919-2.13.803-.597 1.761-1.071 2.873-1.422C9.616 4.175 10.781 4 12 4c1.634 0 3.14.297 4.52.89 1.38.595 2.472 1.404 3.275 2.428.804 1.025 1.205 2.141 1.205 3.35Z" />
        </svg>
        <span>코멘트</span>
        <svg className="comment-launcher-arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7.5 15 5-5-5-5" />
        </svg>
      </button>

      <div
        className={`comment-backdrop${isOpen ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={closePanel}
      />
      <aside
        ref={panelRef}
        id="comment-panel"
        className={`comment-panel${isOpen ? " is-open" : ""}${view === "compose" ? " is-composing" : ""}${editingCommentId !== null ? " is-editing-comment" : ""}${isReturningToList ? " is-returning-to-list" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="comment-panel-title"
        aria-hidden={!isOpen}
        inert={!isOpen}
      >
        <header className="comment-panel-header">
          <div className="comment-panel-heading">
            <button
              className="comment-back"
              type="button"
              aria-label="코멘트 목록으로 돌아가기"
              aria-hidden={view !== "compose"}
              tabIndex={view === "compose" ? 0 : -1}
              onClick={returnToList}
            >
              <Image src="/comment/compose-back.svg" alt="" width={24} height={24} />
            </button>
            <Image className="comment-heading-icon" src="/comment/comment.svg" alt="" width={24} height={24} />
            <h2 id="comment-panel-title">{view === "compose" ? (editingCommentId === null ? "의견 작성" : "댓글 수정") : "코멘트"}</h2>
          </div>
          <button
            ref={closeRef}
            className="comment-close"
            type="button"
            aria-label="코멘트 닫기"
            onClick={closePanel}
          >
            <Image src="/comment/close.svg" alt="" width={24} height={24} />
          </button>
        </header>
        {view === "list" ? (
          <div className="comment-panel-content">
            <div ref={commentListScrollRef} className="comment-list-scroll" onScroll={handleCommentListScroll} role="region" aria-label="댓글 목록">
              <div className="comment-intro">
                <h3>다른 여행자들의<br />경험과 의견을 나누어요. ✈️</h3>
                <p>가보자GO 웹사이트를 둘러본 후 의견, 생각, 감정을 남겨주세요.</p>
              </div>
              <div className="comment-toolbar">
                <p>전체 <strong>{comments.length}</strong></p>
                <div ref={sortControlRef} className={`comment-sort-control${isSortMenuOpen ? " is-open" : ""}`}>
                  <button
                    ref={sortTriggerRef}
                    className="comment-sort-trigger"
                    type="button"
                    aria-label={`코멘트 정렬: ${sortOrder === "newest" ? "최신순" : sortOrder === "popular" ? "공감순" : "답글순"}`}
                    aria-haspopup="listbox"
                    aria-expanded={isSortMenuOpen}
                    aria-controls="comment-sort-menu"
                    onClick={() => setIsSortMenuOpen((current) => !current)}
                    onKeyDown={(event) => {
                      if (!isSortMenuOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                        event.preventDefault();
                        setIsSortMenuOpen(true);
                        requestAnimationFrame(() => {
                          sortControlRef.current?.querySelector<HTMLButtonElement>(
                            `[data-sort-option="${event.key === "ArrowUp" ? "replies" : "newest"}"]`,
                          )?.focus();
                        });
                      }
                    }}
                  >
                    <span>{sortOrder === "newest" ? "최신순" : sortOrder === "popular" ? "공감순" : "답글순"}</span>
                    <Image src="/comment/sort.svg" alt="" width={14} height={14} />
                  </button>
                  <div
                    id="comment-sort-menu"
                    className={`comment-sort-menu${isSortMenuOpen ? " is-open" : ""}`}
                    role="listbox"
                    aria-label="코멘트 정렬 옵션"
                    aria-hidden={!isSortMenuOpen}
                    inert={!isSortMenuOpen}
                    onKeyDown={(event) => {
                      const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='option']"));
                      const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
                      let nextIndex = currentIndex;
                      if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % options.length;
                      else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
                      else if (event.key === "Home") nextIndex = 0;
                      else if (event.key === "End") nextIndex = options.length - 1;
                      else return;
                      event.preventDefault();
                      options[nextIndex]?.focus();
                    }}
                  >
                    {([
                      ["newest", "최신순"],
                      ["popular", "공감순"],
                      ["replies", "답글순"],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        className={`comment-sort-option${sortOrder === value ? " is-active" : ""}`}
                        type="button"
                        role="option"
                        data-sort-option={value}
                        aria-selected={sortOrder === value}
                        onClick={() => selectSortOrder(value)}
                      >
                        <span className="comment-sort-option-label">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className={`comment-list${isSortRevealing ? " is-sort-revealing" : ""}`} aria-live="polite">
                {sortedComments.map((comment, index) => {
                  const isLiked = isCommentLiked(comment);
                  const replyCount = getReplyCount(comment);
                  const visibleLikes = getVisibleLikes(comment);
                  const replies = getCommentReplies(comment);
                  const precedingDateDividers = sortOrder === "newest"
                    ? sortedComments.slice(0, index).filter((item) => item.id === 2).length
                    : 0;
                  const returnItemIndex = index + precedingDateDividers;
                  return (
                    <Fragment key={comment.id}>
                    <article
                      className="comment-item"
                      style={{
                        "--comment-sort-delay": `${40 + Math.min(index, 16) * 45}ms`,
                        "--comment-item-delay": `${180 + Math.min(returnItemIndex, 6) * 45}ms`,
                      } as CSSProperties}
                    >
                      <div className="comment-avatar" aria-hidden="true">
                        <Image src={comment.avatar} alt="" width={40} height={40} />
                      </div>
                      <div className="comment-item-main">
                        <div className="comment-item-top">
                          <div className="comment-text-stack">
                            <strong className="comment-author">{comment.author}</strong>
                            <p className="comment-item-content">{comment.message}</p>
                            <time className="comment-date">{comment.date}</time>
                          </div>
                          {(comment.id === 1 || comment.id === 2 || submittedComments.some((entry) => entry.id === comment.id)) && (
                            <div className={`comment-more-control${openMoreMenuId === comment.id ? " is-open" : ""}`}>
                              <button className="comment-more" type="button" aria-label="댓글 더보기" aria-haspopup="menu" aria-expanded={openMoreMenuId === comment.id} onClick={(event) => {
                                const bounds = event.currentTarget.getBoundingClientRect();
                                const listBounds = commentListScrollRef.current?.getBoundingClientRect();
                                event.currentTarget.parentElement?.classList.toggle("opens-up", Boolean(listBounds && bounds.bottom + 120 > listBounds.bottom));
                                setOpenMoreReplyId(null);
                                setOpenMoreMenuId((current) => current === comment.id ? null : comment.id);
                              }}><Image src="/comment/more.svg" alt="" width={20} height={20} /></button>
                              <div className={`comment-sort-menu comment-more-menu${openMoreMenuId === comment.id ? " is-open" : ""}`} role="menu" aria-hidden={openMoreMenuId !== comment.id}>
                                <button className="comment-sort-option" type="button" role="menuitem" onClick={() => handleCommentMenu(comment, "edit")}><span className="comment-sort-option-label">수정</span></button>
                                <button className="comment-sort-option" type="button" role="menuitem" onClick={() => handleCommentMenu(comment, "delete")}><span className="comment-sort-option-label">삭제</span></button>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="comment-item-bottom">
                          {replyCount > 0 && (
                            <button
                              className="comment-reply-count"
                              type="button"
                              aria-expanded={expandedCommentIds.has(comment.id) && !closingThreadIds.has(comment.id)}
                              onClick={() => toggleThread(comment.id)}
                            >
                              답글 {replyCount}개
                              <Image className="comment-reply-count-chevron" src="/comment/sort.svg" alt="" width={16} height={16} />
                            </button>
                          )}
                          <div className="comment-item-actions">
                          <button
                            className={`comment-like${isLiked ? " is-liked" : ""}${likeAnimationId === comment.id && likeAnimationMode ? ` is-${likeAnimationMode}` : ""}`}
                            type="button"
                            aria-pressed={isLiked}
                            aria-label={`${comment.author}의 의견에 공감`}
                            onClick={() => toggleLike(comment.id)}
                          >
                            <span className="comment-like-visual" aria-hidden="true">
                              <CommentLikeIcons />
                            </span>
                            <span className="comment-like-copy"><span>공감</span><strong>{visibleLikes}</strong></span>
                          </button>
                          <button className="comment-reply" type="button" onClick={() => toggleReply(comment.id)} aria-label="답글 작성">
                            <CommentReplyIcon />
                            <span>답글</span>
                          </button>
                          </div>
                        </div>
                        {(expandedCommentIds.has(comment.id) || closingThreadIds.has(comment.id) || activeReplyId === comment.id) ? (
                          <div
                            ref={(element) => {
                              if (element) commentThreadRefs.current.set(comment.id, element);
                              else commentThreadRefs.current.delete(comment.id);
                            }}
                            className="comment-thread"
                          >
                            {replies.length ? (
                              <div className="comment-replies">
                                {replies.map((reply) => {
                                  const replyLiked = isReplyLiked(reply);
                                  const menuOpen = openMoreReplyId === reply.id;
                                  return (
                                    <div className="comment-thread-reply" key={reply.id}>
                                      <Image className="comment-thread-avatar" src={reply.avatar} alt="" width={40} height={40} />
                                      <div className="comment-thread-content">
                                        <div className="comment-thread-head">
                                          <div className="comment-thread-copy">
                                            <strong className="comment-thread-author">{reply.author}</strong>
                                            <p className="comment-thread-message">{reply.message}</p>
                                            <time className="comment-thread-date">{reply.date}</time>
                                          </div>
                                          {reply.manageable && (
                                            <div className={`comment-more-control${menuOpen ? " is-open" : ""}`}>
                                              <button className="comment-more" type="button" aria-label="답글 더보기" aria-haspopup="menu" aria-expanded={menuOpen} onClick={(event) => {
                                                const bounds = event.currentTarget.getBoundingClientRect();
                                                const listBounds = commentListScrollRef.current?.getBoundingClientRect();
                                                event.currentTarget.parentElement?.classList.toggle("opens-up", Boolean(listBounds && bounds.bottom + 120 > listBounds.bottom));
                                                setOpenMoreMenuId(null);
                                                setOpenMoreReplyId((current) => current === reply.id ? null : reply.id);
                                              }}><Image src="/comment/more.svg" alt="" width={20} height={20} /></button>
                                              <div className={`comment-sort-menu comment-more-menu${menuOpen ? " is-open" : ""}`} role="menu" aria-hidden={!menuOpen}>
                                                <button className="comment-sort-option" type="button" role="menuitem" onClick={() => handleReplyMenu(reply, comment.id, "edit")}><span className="comment-sort-option-label">수정</span></button>
                                                <button className="comment-sort-option" type="button" role="menuitem" onClick={() => handleReplyMenu(reply, comment.id, "delete")}><span className="comment-sort-option-label">삭제</span></button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                        <div className="comment-thread-actions">
                                          <button className={`comment-thread-like comment-like${replyLiked ? " is-liked" : ""}${likeAnimationReplyId === reply.id && likeAnimationReplyMode ? ` is-${likeAnimationReplyMode}` : ""}`} type="button" aria-pressed={replyLiked} aria-label="답글 공감" onClick={() => toggleReplyLike(reply)}>
                                            <span className="comment-like-visual" aria-hidden="true"><CommentLikeIcons /></span>
                                            <span>공감</span><strong>{getReplyLikes(reply)}</strong>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : null}
                            {activeReplyId === comment.id && (
                              <div className="comment-reply-composer">
                              <form
                                className={`comment-reply-form${replyDraft ? " has-text" : ""}${replyError ? " has-error" : ""}`}
                                onPointerDown={(event) => {
                                  const target = event.target as HTMLElement;
                                  if (target === replyInputRef.current || target.closest("button:not(:disabled)")) return;
                                  event.preventDefault();
                                  replyInputRef.current?.focus({ preventScroll: true });
                                }}
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  submitReply(comment.id);
                                }}
                              >
                                <div ref={replyInputWrapRef} className="comment-reply-input-wrap">
                                  <textarea
                                    ref={replyInputRef}
                                    className="comment-reply-input"
                                    name="reply"
                                    rows={1}
                                    value={replyDraft}
                                    onChange={(event) => {
                                      setReplyDraft(event.target.value.slice(0, 1000));
                                      setReplyError(false);
                                    }}
                                    onScroll={syncReplyScroll}
                                    maxLength={1000}
                                    placeholder="답글을 입력해 주세요."
                                    aria-label={`${comment.author}에게 답글 입력`}
                                    aria-describedby={replyError ? `reply-error-${comment.id}` : undefined}
                                  />
                                  <span ref={replyScrollTrackRef} className="comment-reply-scroll-track" aria-hidden="true"><span ref={replyScrollThumbRef} className="comment-reply-scroll-thumb" /></span>
                                </div>
                                <button className="comment-reply-clear" type="button" hidden={!replyDraft} aria-label="답글 지우기" onClick={() => {
                                  setReplyDraft("");
                                  setReplyError(false);
                                  replyInputRef.current?.focus();
                                }}>×</button>
                                <div className="comment-reply-footer">
                                  <span className="comment-character-count comment-reply-count-text"><span>{replyDraft.length}</span> / 1000</span>
                                  <button className="comment-reply-send send" type="submit" aria-disabled={!replyDraft.trim()} aria-label="답글 보내기">
                                    <Img name="imgSendIcon.svg" />
                                  </button>
                                </div>
                              </form>
                              <div className={`comment-required-feedback${replyError ? " is-visible" : ""}`} aria-hidden={!replyError}>
                                <div className="comment-required-feedback-inner"><p id={`reply-error-${comment.id}`} className="comment-required-error comment-reply-error" role="alert">답글을 입력해 주세요.</p></div>
                              </div>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </article>
                    {sortOrder === "newest" && comment.id === 2 && (
                      <div
                        className="comment-date-divider"
                        aria-hidden="true"
                        style={{ "--comment-item-delay": `${180 + Math.min(returnItemIndex + 1, 6) * 45}ms` } as CSSProperties}
                      >
                        <span className="comment-date-chip"><Image src="/comment/calendar.svg" alt="" width={16} height={16} /><time>2026.05.01</time></span>
                      </div>
                    )}
                    </Fragment>
                  );
                })}
              </div>
            </div>
            <div ref={commentListTrackRef} className="comment-list-scroll-track" aria-hidden="true"><span ref={commentListThumbRef} className="comment-list-scroll-thumb" /></div>
            <div ref={commentListFooterRef} className={`comment-panel-footer${isListFooterHidden ? " is-scroll-hidden" : ""}${isReturnPending ? " is-return-pending" : ""}`} onFocusCapture={() => {
              setIsListFooterHidden(false);
              if (listFooterScrollTimerRef.current) clearTimeout(listFooterScrollTimerRef.current);
            }}>
              <button className="comment-primary" type="button" onClick={() => openComposer()}>
                <Image src="/comment/write.svg" alt="" width={20} height={20} />
                나도 의견 작성하기
              </button>
            </div>
          </div>
        ) : (
          <div className="comment-compose-view">
            <form id="comment-form" className="comment-form" onSubmit={submitComment} onScroll={handleComposeScroll}>
              <button className="comment-compose-reset" type="button" onClick={resetComposer}>
                초기화
              </button>
              <div className="comment-compose-fields">
              <div className="comment-compose-title">
                <label className="comment-field-title" htmlFor="comment-message">
                  의견을 자유롭게 말해주세요! <em>필수</em>
                </label>
                <div ref={identityRef} className="comment-identity trip-types" role="radiogroup" aria-label="작성자 표시">
                  <label>
                    <input
                      type="radio"
                      name="identity"
                      value="anonymous"
                      checked={identity === "anonymous"}
                      onChange={() => {
                        setIdentity("anonymous");
                        setFormErrors((current) => ({ ...current, nickname: undefined }));
                      }}
                    />
                    <span>익명</span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="identity"
                      value="nickname"
                      checked={identity === "nickname"}
                      onChange={() => setIdentity("nickname")}
                    />
                    <span>닉네임</span>
                  </label>
                </div>
              </div>
              <div
                className={`comment-nickname-reveal${identity === "nickname" ? " is-expanded" : ""}`}
                aria-hidden={identity !== "nickname"}
                inert={identity !== "nickname"}
              >
                <div className="comment-nickname">
                  <label htmlFor="comment-author">닉네임 <Image src="/comment/compose-help.svg" alt="" title="닉네임은 표시되는 이름입니다." width={14} height={16} /></label>
                  <div className="comment-compose-input">
                    <input
                      ref={nicknameRef}
                      id="comment-author"
                      value={nickname}
                      onChange={(event) => {
                        setNickname(event.target.value.slice(0, 20));
                        if (formErrors.nickname) setFormErrors((current) => ({ ...current, nickname: undefined }));
                      }}
                      maxLength={20}
                      disabled={identity !== "nickname"}
                      placeholder="닉네임을 입력해주세요."
                      aria-invalid={Boolean(formErrors.nickname)}
                      aria-describedby={formErrors.nickname ? "comment-author-error" : undefined}
                    />
                  </div>
                  <div className={`comment-required-feedback${formErrors.nickname ? " is-visible" : ""}`} aria-hidden={!formErrors.nickname}>
                    <div className="comment-required-feedback-inner"><p id="comment-author-error" className="comment-required-error" role="alert">{formErrors.nickname}</p></div>
                  </div>
                </div>
              </div>
              <div className="comment-compose-field comment-message-field">
                <div className="comment-compose-input comment-message-box">
                  <textarea
                    ref={messageRef}
                    id="comment-message"
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      if (formErrors.message) setFormErrors((current) => ({ ...current, message: undefined }));
                    }}
                    maxLength={1000}
                    placeholder="의견을 자유롭게 말해주세요."
                    aria-label="의견을 자유롭게 말해주세요."
                    aria-invalid={Boolean(formErrors.message)}
                    aria-describedby={formErrors.message ? "comment-message-count comment-message-error" : "comment-message-count"}
                  />
                  <span className="comment-character-count" id="comment-message-count">
                    {message.length} / 1000
                  </span>
                </div>
                <div className={`comment-required-feedback${formErrors.message ? " is-visible" : ""}`} aria-hidden={!formErrors.message}>
                  <div className="comment-required-feedback-inner"><p id="comment-message-error" className="comment-required-error" role="alert">{formErrors.message}</p></div>
                </div>
              </div>
              </div>
              <fieldset className="comment-compose-feeling">
                <legend>전반적인 경험은 어떠셨나요? <small>(선택)</small></legend>
                <div className="comment-choice-row">
                  {[
                    { value: "좋았어요", emoji: "😆", label: "좋았어요!" },
                    { value: "보통이에요", emoji: "😐", label: "보통이었어요." },
                    { value: "아쉬워요", emoji: "😭", label: "아쉬워요..." },
                  ].map((option) => (
                    <label key={option.value}>
                      <input
                        type="radio"
                        name="sentiment"
                        value={option.value}
                        checked={sentiment === option.value}
                        onChange={() => setSentiment(option.value)}
                      />
                      <span><b aria-hidden="true">{option.emoji}</b>{option.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </form>
            <div ref={commentComposeFooterRef} className={`comment-panel-footer comment-compose-footer${isComposeFooterHidden ? " is-scroll-hidden" : ""}`} onFocusCapture={resetComposeFooterMotion}>
              <button className="comment-secondary" type="button" onClick={returnToList}>취소</button>
              <button className="comment-primary" type="submit" form="comment-form">
                의견 작성 완료
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
