"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

type CommentSort = "newest" | "popular" | "replies";
type CommentView = "list" | "compose";
type CommentIdentity = "anonymous" | "nickname";

type DemoComment = {
  id: number;
  author: string;
  date: string;
  createdAt: number;
  message: string;
  likes: number;
  replies: number;
  sentiment?: string;
};

const DEMO_COMMENTS: DemoComment[] = [
  {
    id: 1,
    author: "파도타는 고래",
    date: "방금 전",
    createdAt: 4,
    message: "여행지를 찾을 때 예산과 일정을 함께 입력할 수 있어 편했어요. 항공권 결과도 한눈에 비교할 수 있어 좋았습니다!",
    likes: 12,
    replies: 3,
  },
  {
    id: 2,
    author: "노란 풍선",
    date: "1시간 전",
    createdAt: 3,
    message: "둘러보기에서 나라별 여행지를 발견하는 재미가 있네요. 다음 여행은 추천해준 곳으로 가보고 싶어요 ✈️",
    likes: 8,
    replies: 1,
  },
  {
    id: 3,
    author: "익명의 여행자",
    date: "어제",
    createdAt: 2,
    message: "모바일에서도 날짜를 고르고 조건을 수정하는 흐름이 자연스러웠어요. 저장한 항공권을 다시 볼 수 있는 점도 마음에 들어요.",
    likes: 5,
    replies: 2,
  },
  {
    id: 4,
    author: "작은 나침반",
    date: "2일 전",
    createdAt: 1,
    message: "여행 계획을 세우기 시작할 때 어디부터 찾아볼지 막막했는데, 가볍게 둘러보기 좋아요!",
    likes: 3,
    replies: 0,
  },
];

export function CommentLauncher() {
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<CommentView>("list");
  const [sortOrder, setSortOrder] = useState<CommentSort>("newest");
  const [likedCommentIds, setLikedCommentIds] = useState<Set<number>>(() => new Set());
  const [submittedComments, setSubmittedComments] = useState<DemoComment[]>([]);
  const [identity, setIdentity] = useState<CommentIdentity>("anonymous");
  const [nickname, setNickname] = useState("");
  const [message, setMessage] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [formError, setFormError] = useState("");
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const nicknameRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const comments = [...submittedComments, ...DEMO_COMMENTS];
  const sortedComments = [...comments].sort((first, second) => {
    if (sortOrder === "popular") {
      const popularity =
        second.likes + Number(likedCommentIds.has(second.id)) -
        (first.likes + Number(likedCommentIds.has(first.id)));
      if (popularity !== 0) return popularity;
    }

    if (sortOrder === "replies" && second.replies !== first.replies) {
      return second.replies - first.replies;
    }

    return second.createdAt - first.createdAt;
  });

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const launcherButton = launcherRef.current;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        return;
      }

      if (event.key === "Tab") {
        const focusableElements = panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusableElements?.length) return;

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
      document.body.style.overflow = previousOverflow;
      launcherButton?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && view === "compose") {
      if (identity === "nickname") nicknameRef.current?.focus();
      else messageRef.current?.focus();
    }
  }, [identity, isOpen, view]);

  function resetComposer() {
    setIdentity("anonymous");
    setNickname("");
    setMessage("");
    setSentiment("");
    setFormError("");
  }

  function returnToList() {
    setView("list");
    setFormError("");
  }

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedMessage = message.trim();
    const trimmedNickname = nickname.trim();

    if (!trimmedMessage) {
      setFormError("의견을 입력해 주세요.");
      messageRef.current?.focus();
      return;
    }

    if (identity === "nickname" && !trimmedNickname) {
      setFormError("닉네임을 입력해 주세요.");
      nicknameRef.current?.focus();
      return;
    }

    setSubmittedComments((current) => [
      {
        id: Date.now(),
        author: identity === "nickname" ? trimmedNickname : "익명",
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
    setView("list");
  }

  return (
    <>
      <button
        ref={launcherRef}
        className="comment-launcher"
        type="button"
        aria-label="코멘트 열기"
        aria-haspopup="dialog"
        aria-controls="comment-panel"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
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
        onClick={() => setIsOpen(false)}
      />
      <aside
        ref={panelRef}
        id="comment-panel"
        className={`comment-panel${isOpen ? " is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="comment-panel-title"
        aria-hidden={!isOpen}
        inert={!isOpen}
      >
        <header className="comment-panel-header">
          <div className="comment-panel-heading">
            {view === "compose" && (
              <button
                className="comment-back"
                type="button"
                aria-label="코멘트 목록으로 돌아가기"
                onClick={returnToList}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m15 18-6-6 6-6M9 12h12" />
                </svg>
              </button>
            )}
            <svg className="comment-heading-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 10.667c0 1.208-.402 2.324-1.205 3.349-.804 1.024-1.895 1.833-3.275 2.427-1.38.594-2.886.89-4.52.89-.469 0-.954-.027-1.456-.083-1.326 1.216-2.866 2.056-4.62 2.52-.329.098-.71.174-1.146.23-.114.014-.216-.017-.307-.093-.09-.077-.149-.177-.176-.302v-.01c-.02-.029-.022-.07-.005-.125.016-.056.023-.09.02-.104-.004-.014.011-.048.045-.1l.06-.094.07-.089.08-.094.312-.36c.16-.184.277-.316.347-.396.07-.08.174-.217.311-.411.137-.195.247-.372.327-.532.08-.16.17-.365.27-.615.1-.25.187-.514.26-.791C5.344 15.267 4.515 14.503 3.91 13.594 3.303 12.684 3 11.709 3 10.667c0-.903.238-1.765.713-2.589.475-.823 1.115-1.533 1.919-2.13.803-.597 1.761-1.071 2.873-1.422C9.616 4.175 10.781 4 12 4c1.634 0 3.14.297 4.52.89 1.38.595 2.472 1.404 3.275 2.428.804 1.025 1.205 2.141 1.205 3.35Z" />
            </svg>
            <h2 id="comment-panel-title">{view === "compose" ? "의견 작성" : "코멘트"}</h2>
          </div>
          <button
            ref={closeRef}
            className="comment-close"
            type="button"
            aria-label="코멘트 닫기"
            onClick={() => setIsOpen(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        {view === "list" ? (
          <div className="comment-panel-content">
            <div className="comment-list-scroll" role="region" aria-label="댓글 목록">
              <div className="comment-intro">
                <h3>다른 여행자들의<br />경험과 의견을 나누어요. ✈️</h3>
                <p>가보자GO 웹사이트를 둘러본 후 의견, 생각, 감정을 남겨주세요.</p>
              </div>
              <div className="comment-toolbar">
                <p>전체 <strong>{comments.length}</strong></p>
                <label className="comment-sort-label" htmlFor="comment-sort">댓글 정렬</label>
                <select
                  id="comment-sort"
                  className="comment-sort"
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value as CommentSort)}
                >
                  <option value="newest">최신순</option>
                  <option value="popular">공감순</option>
                  <option value="replies">답글순</option>
                </select>
              </div>
              <div className="comment-list" aria-live="polite">
                {sortedComments.map((comment) => {
                  const isLiked = likedCommentIds.has(comment.id);
                  return (
                    <article className="comment-item" key={comment.id}>
                      <div className="comment-avatar" aria-hidden="true">
                        {comment.author.slice(0, 1)}
                      </div>
                      <div className="comment-item-main">
                        <div className="comment-item-top">
                          <div className="comment-text-stack">
                            <strong className="comment-author">{comment.author}</strong>
                            <time className="comment-date">{comment.date}</time>
                          </div>
                        </div>
                        <p className="comment-item-content">{comment.message}</p>
                        {comment.sentiment && (
                          <span className="comment-sentiment">전반적인 경험 · {comment.sentiment}</span>
                        )}
                        <div className="comment-item-bottom">
                          <span className="comment-reply-count">
                            답글 {comment.replies > 0 ? comment.replies : "없음"}
                          </span>
                          <button
                            className={`comment-like${isLiked ? " is-liked" : ""}`}
                            type="button"
                            aria-pressed={isLiked}
                            aria-label={`${comment.author} 댓글 공감 ${comment.likes + Number(isLiked)}개${isLiked ? ", 공감 취소" : ", 공감하기"}`}
                            onClick={() => {
                              setLikedCommentIds((current) => {
                                const next = new Set(current);
                                if (next.has(comment.id)) next.delete(comment.id);
                                else next.add(comment.id);
                                return next;
                              });
                            }}
                          >
                            <svg viewBox="0 0 20 20" aria-hidden="true">
                              <path d="M10 17s-6.5-3.8-6.5-8.3A3.7 3.7 0 0 1 10 6.4a3.7 3.7 0 0 1 6.5 2.3C16.5 13.2 10 17 10 17Z" />
                            </svg>
                            <strong>{comment.likes + Number(isLiked)}</strong>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            <div className="comment-panel-footer">
              <button className="comment-primary" type="button" onClick={() => setView("compose")}>
                의견 작성하기
              </button>
            </div>
          </div>
        ) : (
          <div className="comment-compose-view">
            <form id="comment-form" className="comment-form" onSubmit={submitComment}>
              <button className="comment-compose-reset" type="button" onClick={resetComposer}>
                초기화
              </button>
              <div className="comment-compose-title">
                <label className="comment-field-title" htmlFor="comment-message">
                  의견을 자유롭게 말해주세요! <em>필수</em>
                </label>
                <div className="comment-identity" role="radiogroup" aria-label="작성자 표시">
                  <label>
                    <input
                      type="radio"
                      name="identity"
                      value="anonymous"
                      checked={identity === "anonymous"}
                      onChange={() => setIdentity("anonymous")}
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
              {identity === "nickname" && (
                <div className="comment-compose-field">
                  <label htmlFor="comment-author">닉네임 <em>필수</em></label>
                  <input
                    ref={nicknameRef}
                    id="comment-author"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value.slice(0, 20))}
                    maxLength={20}
                    placeholder="닉네임을 입력해주세요."
                    aria-invalid={Boolean(formError && !nickname.trim())}
                  />
                  <span className="comment-inline-count">{nickname.length} / 20</span>
                </div>
              )}
              <div className="comment-compose-field comment-message-field">
                <label className="comment-field-title" htmlFor="comment-message">
                  의견 <em>필수</em>
                </label>
                <textarea
                  ref={messageRef}
                  id="comment-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={1000}
                  placeholder="의견을 자유롭게 말해주세요."
                  aria-invalid={Boolean(formError && !message.trim())}
                  aria-describedby="comment-message-count"
                />
                <span className="comment-inline-count" id="comment-message-count">
                  {message.length} / 1000
                </span>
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
              {formError && <p className="comment-form-error" role="alert">{formError}</p>}
            </form>
            <div className="comment-panel-footer comment-compose-footer">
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
