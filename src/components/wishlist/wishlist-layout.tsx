"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { LoginDialog } from "@/components/main/login-dialog";
import { WishlistPanel } from "@/components/wishlist/wishlist-panel";

export function WishlistLayout() {
  const [sessionVersion, setSessionVersion] = useState(0);

  return (
    <>
      <header className="wishlist-header">
        <div className="wishlist-header-inner wishlist-container">
          <div className="wishlist-brand-group">
            <Link className="wishlist-back" href="/" aria-label="메인 페이지로 돌아가기">
              <Image src="/booking/back-arrow.svg" alt="" width={20} height={20} />
            </Link>
            <Link className="brand" href="/">가보자 <span>GO</span></Link>
          </div>
          <LoginDialog
            triggerClassName="wishlist-login"
            showWishlistLink={false}
            onSessionChange={() => setSessionVersion((version) => version + 1)}
          />
        </div>
      </header>
      <main className="wishlist-main wishlist-container">
        <h1>위시리스트</h1>
        <WishlistPanel sessionVersion={sessionVersion} />
      </main>
    </>
  );
}
