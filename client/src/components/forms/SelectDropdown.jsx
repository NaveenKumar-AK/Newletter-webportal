import React, { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { FormFieldWrapper } from './FormFieldWrapper.jsx';

export const SelectDropdown = forwardRef(function SelectDropdown(
  {
    id: providedId,
    label,
    required = false,
    options = [],
    placeholder = 'Select an option',
    helperText,
    error,
    className = '',
    selectClassName = '',
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const describedBy = error ? `${id}-error` : helperText ? `${id}-helper` : undefined;

  const normalizedOptions = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );

  return (
    <FormFieldWrapper
      id={id}
      label={label}
      required={required}
      helperText={helperText}
      error={error}
      className={className}
    >
      <div className="relative">
        <select
          ref={ref}
          id={id}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`block w-full appearance-none rounded-lg border bg-white py-2.5 pl-3.5 pr-9 text-sm text-tce-text transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-100 ${
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
              : 'border-slate-300 focus:border-tce-secondary focus:ring-tce-secondary/20'
          } ${selectClassName}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {normalizedOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
      </div>
    </FormFieldWrapper>
  );
});
