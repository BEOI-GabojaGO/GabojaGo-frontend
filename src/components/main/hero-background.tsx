"use client";

import { useEffect } from "react";

type HeroBackgroundProps = {
  images: readonly string[];
};

function waitForDecode(image: HTMLImageElement) {
  if (image.complete && image.naturalWidth > 0) return image.decode?.().catch(() => {}) ?? Promise.resolve();

  return new Promise<void>((resolve) => {
    const finish = () => {
      image.removeEventListener("load", finish);
      image.removeEventListener("error", finish);
      resolve();
    };
    image.addEventListener("load", finish, { once: true });
    image.addEventListener("error", finish, { once: true });
  });
}

export function HeroBackground({ images }: HeroBackgroundProps) {
  useEffect(() => {
    const slides = [...document.querySelectorAll<HTMLElement>(".hero-background-slide")];
    if (slides.length < 2 || images.length < 2) return;

    let activeSlide = 0;
    let activeImage = 0;
    let rotationTimer: number | undefined;
    let cancelled = false;

    const schedule = () => {
      window.clearTimeout(rotationTimer);
      rotationTimer = window.setTimeout(() => void rotate(), 6500);
    };

    const rotate = async () => {
      if (cancelled) return;
      if (document.hidden) {
        schedule();
        return;
      }

      const nextImage = (activeImage + 1) % images.length;
      const nextSlide = (activeSlide + 1) % slides.length;
      const image = slides[nextSlide].querySelector<HTMLImageElement>("img");
      if (!image) return;

      image.src = images[nextImage];
      await waitForDecode(image);
      if (cancelled) return;

      slides[nextSlide].classList.add("is-active");
      slides[activeSlide].classList.remove("is-active");
      activeSlide = nextSlide;
      activeImage = nextImage;
      schedule();
    };

    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(rotationTimer);
    };
  }, [images]);

  return (
    <div className="hero-background" aria-hidden="true">
      <picture className="hero-background-slide is-active">
        <img src={images[0]} alt="" fetchPriority="high" />
      </picture>
      <picture className="hero-background-slide">
        <img src={images[1]} alt="" fetchPriority="low" />
      </picture>
    </div>
  );
}
