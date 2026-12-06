import React from 'react';
import { Loader2 } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
};

export function PrimaryButton({
  type = 'button',
  size = 'md',
  isLoading = false,
  disabled = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  children,
  className = '',
  ...props
}) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-tce-primary font-medium text-white shadow-sm transition-colors hover:bg-[#1b3e69] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tce-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
        SIZE_CLASSES[size] || SIZE_CLASSES.md
      } ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
      {!isLoading && RightIcon && <RightIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
    </button>
  );
}
