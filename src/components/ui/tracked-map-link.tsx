"use client";

import type { ReactNode } from "react";
import { sendAnalyticsEvent } from "@/lib/analytics";

type TrackedMapLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
  trackRoute?: boolean;
};

export default function TrackedMapLink({ href, children, className, trackRoute = false }: TrackedMapLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={trackRoute ? () => sendAnalyticsEvent("route_click") : undefined}
    >
      {children}
    </a>
  );
}
