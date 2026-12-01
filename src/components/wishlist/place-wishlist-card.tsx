import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { placeOf, type PlaceWishlistItem } from "@/lib/explore";

export function PlaceWishlistCard({
  item,
  loadPhotoEarly,
  deleting,
  disabled,
  onDelete,
}: {
  item: PlaceWishlistItem;
  loadPhotoEarly: boolean;
  deleting: boolean;
  disabled: boolean;
  onDelete: () => void;
}) {
  const place = placeOf(item);
  const photo = place.imageUrl;
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const location = [...new Set([item.countryNameKo, item.cityNameKo].filter(Boolean))].join(" · ");

  return (
    <article className="wishlist-place-card">
      <div className="wishlist-place-media">
        {photo && photo !== failedPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- 둘러보기와 같은 CloudFront 사진 URL을 사용한다.
          <img
            className="wishlist-place-photo"
            src={photo}
            alt={place.name}
            width={342}
            height={220}
            loading={loadPhotoEarly ? "eager" : "lazy"}
            fetchPriority={loadPhotoEarly ? "low" : undefined}
            decoding="async"
            onError={() => setFailedPhoto(photo)}
          />
        ) : <span className="wishlist-place-photo-empty">사진 준비 중</span>}
        <button
          className="wishlist-place-heart"
          type="button"
          aria-label={deleting ? `${place.name} 찜 해제 중` : `${place.name} 찜 해제`}
          aria-busy={deleting || undefined}
          disabled={disabled}
          onClick={onDelete}
        >
          <Image src="/explore/heart-filled.svg" alt="" width={20} height={20} />
        </button>
      </div>
      <div className="wishlist-place-body">
        {location && <p className="wishlist-place-location">{location}</p>}
        <h2>{place.name}</h2>
        {place.description && <p className="wishlist-place-description">{place.description}</p>}
        {place.hashtags.length > 0 && (
          <ul className="wishlist-place-tags" aria-label="해시태그">
            {place.hashtags.map((tag) => <li key={tag}># {tag}</li>)}
          </ul>
        )}
        <Link className="wishlist-place-link" href={`/explore/${item.countryCode}`}>
          나라 페이지 보기
        </Link>
      </div>
    </article>
  );
}
