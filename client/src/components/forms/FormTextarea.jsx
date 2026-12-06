import React, { forwardRef, useId, useState } from 'react';
import { FormFieldWrapper } from './FormFieldWrapper.jsx';
import { countWords } from '../../utils/wordCount.js';

export const FormTextarea = forwardRef(function FormTextarea(
  {
    id: providedId,
    label,
    required = false,
    helperText,
    error,
    rows = 4,
    showWordCount = false,
    minWords,
    maxWords,
    value,
    defaultValue = '',
    onChange,
    className = '',
    textareaClassName = '',
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentText = value !== undefined ? value : internalValue;
  const words = countWords(currentText);

  const isOutOfRange =
    showWordCount &&
    ((minWords !== undefined && words < minWords) ||
      (maxWords !== undefined && words > maxWords));

  const describedBy = error ? `${id}-error` : helperText ? `${id}-helper` : undefined;

  const handleChange = (event) => {
    if (value === undefined) {
      setInternalValue(event.target.value);
    }
    onChange?.(event);
  };

  const wordCountBadge = showWordCount ? (
    <span
      className={`text-xs font-medium ${
        words === 0
          ? 'text-slate-500'
          : isOutOfRange
            ? 'text-amber-700'
            : 'text-tce-secondary'
      }`}
    >
      {words} {words === 1 ? 'word' : 'words'}
      {minWords !== undefined && maxWords !== undefined
        ? ` (${minWords}–${maxWords} required)`
        : maxWords !== undefined
          ? ` (max ${maxWords})`
          : ''}
    </span>
  ) : null;

  return (
    <FormFieldWrapper
      id={id}
      label={label}
      required={required}
      helperText={helperText}
      error={error}
      footerRight={wordCountBadge}
      className={className}
    >
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        required={required}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={handleChange}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-tce-text placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-100 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
            : 'border-slate-300 focus:border-tce-secondary focus:ring-tce-secondary/20'
        } ${textareaClassName}`}
        {...props}
      />
    </FormFieldWrapper>
  );
});
