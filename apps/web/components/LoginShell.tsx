"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Login layout. The image fills the full window height at its own aspect ratio, so its size never
 * changes with the width: only the space around the form does. When that space drops below
 * FORM_MIN_PX, the next narrower image is used (3:2 → 4:3 → 1:1). Below that: "boxed" (image in a
 * card beside the form card, from BOXED_MIN_PX wide), then "phone" (form only, no image).
 *
 * The choice needs both width and height, which CSS media queries cannot combine this way, so an
 * inline script sets it before first paint and an effect keeps it updated on resize.
 */
const FORM_MIN_PX = 340;
/** Below this window width the full-height image is never used: image box beside the form instead. */
const SPLIT_MIN_PX = 1200;
const BOXED_MIN_PX = 576;
const HEROES: [string, number][] = [["3x2", 3 / 2], ["4x3", 4 / 3], ["1x1", 1]];
/** Written out in full so Tailwind generates them. */
const SHOW_WHEN: Record<string, string> = {
  "3x2": "group-data-[hero=3x2]:block",
  "4x3": "group-data-[hero=4x3]:block",
  "1x1": "group-data-[hero=1x1]:block",
};

const pickScript = `(function(m){function p(){var w=innerWidth,h=innerHeight,H=${JSON.stringify(HEROES)},c=null;
if(w>=${SPLIT_MIN_PX})for(var i=0;i<H.length;i++){if(w-h*H[i][1]>=${FORM_MIN_PX}){c=H[i][0];break;}}
m.dataset.layout=c?"split":w>=${BOXED_MIN_PX}?"boxed":"phone";m.dataset.hero=c||"";}p();})(document.currentScript.parentElement)`;

function pick(): { layout: "split" | "boxed" | "phone"; hero: string } {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const hit = w >= SPLIT_MIN_PX ? HEROES.find(([, r]) => w - h * r >= FORM_MIN_PX) : undefined;
  if (hit) return { layout: "split", hero: hit[0] };
  return { layout: w >= BOXED_MIN_PX ? "boxed" : "phone", hero: "" };
}

export function LoginShell({ alt, children }: { alt: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const apply = () => {
      const el = ref.current;
      if (!el) return;
      const { layout, hero } = pick();
      el.dataset.layout = layout;
      el.dataset.hero = hero;
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  const heroImg = (key: string) => (
    // Hidden ones are lazy, so only the image shown is downloaded.
    // eslint-disable-next-line @next/next/no-img-element
    <img key={key} src={`/login-${key}.webp`} alt={alt} loading="lazy" className={`hidden h-full w-auto max-w-none ${SHOW_WHEN[key]}`} />
  );

  return (
    <main
      ref={ref}
      data-login
      data-layout="phone"
      suppressHydrationWarning
      className="group flex min-h-dvh w-full flex-col data-[layout=split]:h-dvh data-[layout=split]:flex-row"
    >
      <script dangerouslySetInnerHTML={{ __html: pickScript }} />
      {/* Split: full-height image at its own aspect ratio. */}
      <div className="hidden h-full flex-none group-data-[layout=split]:flex">
        {heroImg("3x2")}
        {heroImg("4x3")}
        {heroImg("1x1")}
      </div>
      <div className="flex w-full flex-1 flex-col gap-3 px-6 py-4 group-data-[layout=split]:min-w-0 group-data-[layout=split]:px-4 group-data-[layout=split]:overflow-y-auto">{children}</div>
    </main>
  );
}
