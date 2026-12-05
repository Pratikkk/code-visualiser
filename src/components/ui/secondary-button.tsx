"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

export interface SecondaryButtonProps
  extends Omit<React.ComponentProps<typeof Button>, "size" | "variant"> {
  size?: "sm" | "default" | "lg";
}

/** Secondary action button: emerald outline, consistent height and typography across panels. */
export function SecondaryButton({
  className,
  size = "default",
  ...props
}: SecondaryButtonProps) {
  return (
    <Button
      size={size}
      variant="outline"
      className={`border-emerald-300 text-emerald-700 hover:bg-emerald-50 h-11 ${className ?? ""}`}
      {...props}
    />
  );
}
