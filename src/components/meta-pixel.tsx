"use client";

/**
 * Meta (Facebook) Pixel — client-side tracking component.
 *
 * Injects the official Meta Pixel base snippet via next/script.
 * Supports:
 *   • Automatic PageView tracking across SPA route transitions (without double-firing on initial load)
 *   • Standard eCommerce events: ViewContent, InitiateCheckout, AddToCart, Contact, Purchase
 *   • Event deduplication support with Meta Conversions API (CAPI) via eventID
 *   • Optional test_event_code support for Meta Events Manager testing
 */

import Script from "next/script";
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export const DEFAULT_PIXEL_ID = "1363635315929272";
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || DEFAULT_PIXEL_ID;

let globalTestEventCode = "";

// ── Event helpers (importable from anywhere) ───────────────────────────────

/** Track a PageView event explicitly. */
export function trackPageView() {
  if (typeof window === "undefined" || !window.fbq) return;
  window.fbq("track", "PageView");
}

/** Track a ViewContent event (product page view). */
export function trackViewContent(opts: {
  contentName: string;
  value?: number;
  currency?: string;
  contentIds?: string[];
  contentType?: string;
}) {
  if (typeof window === "undefined" || !window.fbq) return;
  const customData: Record<string, unknown> = {
    content_name: opts.contentName,
    content_type: opts.contentType ?? "product",
    value: opts.value,
    currency: opts.currency ?? "BDT"
  };
  if (opts.contentIds && opts.contentIds.length > 0) {
    customData.content_ids = opts.contentIds;
  }
  const extraOpts: Record<string, unknown> = {};
  if (globalTestEventCode) {
    extraOpts.test_event_code = globalTestEventCode;
  }
  window.fbq("track", "ViewContent", customData, extraOpts);
}

/** Track InitiateCheckout when customer engages with order flow. */
export function trackInitiateCheckout(opts: {
  value?: number;
  currency?: string;
  contentName?: string;
  numItems?: number;
  contentIds?: string[];
}) {
  if (typeof window === "undefined" || !window.fbq) return;
  const customData: Record<string, unknown> = {
    value: opts.value,
    currency: opts.currency ?? "BDT",
    content_name: opts.contentName ?? "",
    num_items: opts.numItems ?? 1,
    content_type: "product"
  };
  if (opts.contentIds && opts.contentIds.length > 0) {
    customData.content_ids = opts.contentIds;
  }
  const extraOpts: Record<string, unknown> = {};
  if (globalTestEventCode) {
    extraOpts.test_event_code = globalTestEventCode;
  }
  window.fbq("track", "InitiateCheckout", customData, extraOpts);
}

/** Track AddToCart event. */
export function trackAddToCart(opts: {
  contentName: string;
  value?: number;
  currency?: string;
  numItems?: number;
  contentIds?: string[];
}) {
  if (typeof window === "undefined" || !window.fbq) return;
  const customData: Record<string, unknown> = {
    content_name: opts.contentName,
    content_type: "product",
    value: opts.value,
    currency: opts.currency ?? "BDT",
    num_items: opts.numItems ?? 1
  };
  if (opts.contentIds && opts.contentIds.length > 0) {
    customData.content_ids = opts.contentIds;
  }
  const extraOpts: Record<string, unknown> = {};
  if (globalTestEventCode) {
    extraOpts.test_event_code = globalTestEventCode;
  }
  window.fbq("track", "AddToCart", customData, extraOpts);
}

/** Track Contact event (WhatsApp / Call button clicks). */
export function trackContact(opts?: {
  method?: string;
  contentName?: string;
}) {
  if (typeof window === "undefined" || !window.fbq) return;
  const customData: Record<string, unknown> = {
    content_name: opts?.contentName ?? "Customer Contact",
    ...(opts?.method ? { contact_method: opts.method } : {})
  };
  const extraOpts: Record<string, unknown> = {};
  if (globalTestEventCode) {
    extraOpts.test_event_code = globalTestEventCode;
  }
  window.fbq("track", "Contact", customData, extraOpts);
}

/**
 * Track a Purchase event.
 * Pass the same eventId used in server-side CAPI call for deduplication.
 */
export function trackPurchase(opts: {
  eventId: string;
  value: number;
  currency?: string;
  contentName?: string;
  numItems?: number;
  contentIds?: string[];
}) {
  if (typeof window === "undefined" || !window.fbq) return;
  const customData: Record<string, unknown> = {
    value: opts.value,
    currency: opts.currency ?? "BDT",
    content_name: opts.contentName ?? "",
    num_items: opts.numItems ?? 1,
    content_type: "product"
  };
  if (opts.contentIds && opts.contentIds.length > 0) {
    customData.content_ids = opts.contentIds;
  }
  const extraOpts: Record<string, unknown> = { eventID: opts.eventId };
  if (globalTestEventCode) {
    extraOpts.test_event_code = globalTestEventCode;
  }
  window.fbq("track", "Purchase", customData, extraOpts);
}

/** Track custom Meta Pixel events. */
export function trackCustom(eventName: string, data?: Record<string, unknown>) {
  if (typeof window === "undefined" || !window.fbq) return;
  window.fbq("trackCustom", eventName, data);
}

// ── Component ──────────────────────────────────────────────────────────────

function PixelPageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstMount = useRef(true);

  useEffect(() => {
    // Prevent double-tracking PageView on the initial page load (since base script executes PageView)
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (typeof window !== "undefined" && window.fbq) {
      window.fbq("track", "PageView");
    }
  }, [pathname, searchParams]);

  return null;
}

export function MetaPixel({
  pixelId,
  testEventCode
}: {
  pixelId?: string;
  testEventCode?: string;
}) {
  const activePixelId = (pixelId && pixelId.trim() !== "") ? pixelId : PIXEL_ID;

  useEffect(() => {
    if (testEventCode) {
      globalTestEventCode = testEventCode;
    }
  }, [testEventCode]);

  if (!activePixelId) return null;

  return (
    <>
      {/* Facebook Pixel base code */}
      <Script
        id="fb-pixel"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${activePixelId}');
            ${testEventCode ? `fbq('set', 'options', 'custom', {test_event_code: '${testEventCode}'});` : ""}
            fbq('track', 'PageView');
          `
        }}
      />
      {/* Noscript fallback */}
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${activePixelId}&ev=PageView&noscript=1${testEventCode ? `&cd[test_event_code]=${testEventCode}` : ""}`}
          alt=""
        />
      </noscript>
      {/* Route-change tracker */}
      <PixelPageViewTracker />
    </>
  );
}
