"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";

export type AlertBannerVariant = "error" | "warning" | "info" | "success";

interface AlertBannerProps {
  /** The message to display */
  message: string;
  /** Variant determines color styling and icon */
  variant?: AlertBannerVariant;
  /** Optional title shown above the message */
  title?: string;
  /** When true, the banner can be dismissed by the user */
  dismissible?: boolean;
  /** Callback fired when the banner is dismissed */
  onDismiss?: () => void;
  /** Override className */
  className?: string;
}

/**
 * Accessible alert banner used for inline error / warning / info / success messages.
 *
 * - `role="alert"` announces changes to screen readers immediately
 * - `aria-live="polite"` ensures updates are announced without interrupting
 * - Color + icon combination reinforces meaning beyond color alone
 */
export function AlertBanner({
  message,
  variant = "error",
  title,
  dismissible = false,
  onDismiss,
  className,
}: AlertBannerProps) {
  const styles: Record<AlertBannerVariant, { bg: string; border: string; text: string; icon: string }> = {
    error: {
      bg: "bg-rose-50",
      border: "border-rose-200",
      text: "text-rose-700",
      icon: "text-rose-600",
    },
    warning: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-700",
      icon: "text-amber-600",
    },
    info: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-700",
      icon: "text-blue-600",
    },
    success: {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      text: "text-emerald-700",
      icon: "text-emerald-600",
    },
  };

  const s = styles[variant];

  return (
    <div
      role="alert"
      aria-live="polite"
      className={React.Children.count(
        React.Children.toArray([title, message, dismissible && <span />])
      ) > 0
        ? `flex items-start gap-2 rounded-lg ${s.bg} ${s.border} p-3 text-sm ${s.text} ${className ?? ""}`
        : `flex items-start gap-2 rounded-lg ${s.bg} ${s.border} p-3 text-sm ${s.text} ${className ?? ""}`}
    >
      <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${s.icon}`} aria-hidden="true" />
      <div className="flex flex-col min-w-0">
        {title && (
          <h3 className="font-semibold leading-none">{title}</h3>
        )}
        <span className="leading-relaxed">{message}</span>
      </div>
      {dismissible && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto shrink-0 rounded-md p-1 text-current hover:bg-current/10 transition-colors"
          aria-label="Dismiss alert"
        >
          <span className="sr-only">Dismiss alert</span>
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
