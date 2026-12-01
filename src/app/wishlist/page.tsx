import { Noto_Sans_KR } from "next/font/google";
import { SiteFooter } from "@/components/main/footer-nav";
import { WishlistLayout } from "@/components/wishlist/wishlist-layout";
import "./wishlist.css";

export const metadata = { title: "위시리스트 | 가보자GO" };
const notoSansKr = Noto_Sans_KR({ subsets: ["latin"], preload: false, variable: "--font-noto-kr" });

export default function WishlistPage() {
  return (
    <div className={`wishlist-page ${notoSansKr.variable}`}>
      <WishlistLayout />
      <SiteFooter />
    </div>
  );
}
