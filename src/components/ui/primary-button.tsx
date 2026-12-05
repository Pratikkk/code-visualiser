"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

export interface PrimaryButtonProps
  extends Omit<React.ComponentProps<typeof Button>, "size" | "variant"> {
  size?: "sm" | "default" | "lg";
}

/** Primary action button: emerald-filled, consistent height and typography across panels. */
export function PrimaryButton({
  className,
  size = "default",
  ...props
}: PrimaryButtonProps) {
  return (
    <Button
      size={size}
      className={`bg-emerald-600 text-white hover:bg-emerald-700 h-11 ${className ?? ""}`}
      {...props}
    />
  );
}
