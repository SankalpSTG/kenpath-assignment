"use client";

import { buttonClass } from "./ui";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className={buttonClass("secondary")} onClick={() => window.print()}>
      🖨 {label}
    </button>
  );
}
