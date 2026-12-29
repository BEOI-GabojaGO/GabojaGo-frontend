import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { CommentLauncher } from "@/components/comment-launcher";
import { RouteTransitionLoader } from "@/components/route-transition-loader";
import { SiteLoader } from "@/components/site-loader";
import "./globals.css";

export const metadata: Metadata = {
  title: "가보자GO",
  description: "조건에 맞는 항공권을 한 번에 찾아보세요.",
};

/** 모바일 브라우저 주소창 색. 브랜드 색과 같다. */
export const viewport: Viewport = { themeColor: "#ff385c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full">
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-5ZKS2PJV"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-5ZKS2PJV');`}
        </Script>
        {/* 새로고침·첫 접속 때만 보인다. 레이아웃은 클라이언트 이동 때 다시 그려지지 않는다. */}
        <SiteLoader label="가보자GO 페이지를 불러오는 중" />
        <RouteTransitionLoader />
        {children}
        <CommentLauncher />
      </body>
    </html>
  );
}
