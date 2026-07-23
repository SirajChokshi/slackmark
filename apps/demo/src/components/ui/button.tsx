"use client";

import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps, ReactElement, ReactNode } from "react";

const quietClass =
  "inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#c8c7cc] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#454447] select-none hover:border-[#98979d] hover:text-[#4a154b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color-mix(in_srgb,var(--color-slack-blue)_70%,white)] data-disabled:cursor-not-allowed data-disabled:opacity-50";

export type ButtonVariant = "quiet";

export interface ButtonProps extends Omit<ComponentProps<typeof BaseButton>, "className"> {
  readonly children: ReactNode;
  readonly className?: string;
  readonly variant?: ButtonVariant;
}

export function buttonClass(variant: ButtonVariant = "quiet"): string {
  return variant === "quiet" ? quietClass : quietClass;
}

export function Button({
  children,
  className,
  variant = "quiet",
  ...props
}: ButtonProps): ReactElement {
  const classes =
    className === undefined ? buttonClass(variant) : `${buttonClass(variant)} ${className}`;
  return (
    <BaseButton className={classes} {...props}>
      {children}
    </BaseButton>
  );
}
