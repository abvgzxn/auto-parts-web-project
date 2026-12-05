"use client";

import type { ReactNode } from "react";
import { sendAnalyticsEvent } from "@/lib/analytics";

type TrackedMapLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
};

export default function TrackedMapLink({ href, children, className }: TrackedMapLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => sendAnalyticsEvent("route_click")}
    >
      {children}
    </a>
  );
}
