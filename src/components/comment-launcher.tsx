"use client";

import { useEffect, useRef, useState } from "react";

export function CommentLauncher() {
  const [isOpen, setIsOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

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
            <svg className="comment-heading-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 10.667c0 1.208-.402 2.324-1.205 3.349-.804 1.024-1.895 1.833-3.275 2.427-1.38.594-2.886.89-4.52.89-.469 0-.954-.027-1.456-.083-1.326 1.216-2.866 2.056-4.62 2.52-.329.098-.71.174-1.146.23-.114.014-.216-.017-.307-.093-.09-.077-.149-.177-.176-.302v-.01c-.02-.029-.022-.07-.005-.125.016-.056.023-.09.02-.104-.004-.014.011-.048.045-.1l.06-.094.07-.089.08-.094.312-.36c.16-.184.277-.316.347-.396.07-.08.174-.217.311-.411.137-.195.247-.372.327-.532.08-.16.17-.365.27-.615.1-.25.187-.514.26-.791C5.344 15.267 4.515 14.503 3.91 13.594 3.303 12.684 3 11.709 3 10.667c0-.903.238-1.765.713-2.589.475-.823 1.115-1.533 1.919-2.13.803-.597 1.761-1.071 2.873-1.422C9.616 4.175 10.781 4 12 4c1.634 0 3.14.297 4.52.89 1.38.595 2.472 1.404 3.275 2.428.804 1.025 1.205 2.141 1.205 3.35Z" />
            </svg>
            <h2 id="comment-panel-title">코멘트</h2>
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
        <div className="comment-panel-content">
          <div className="comment-intro">
            <h3>다른 여행자들의<br />경험과 의견을 나누어요. ✈️</h3>
            <p>가보자GO 웹사이트를 둘러본 후 의견, 생각, 감정을 남겨주세요.</p>
          </div>
          <div className="comment-empty" role="status">
            아직 등록된 코멘트가 없습니다.
          </div>
        </div>
      </aside>
    </>
  );
}
