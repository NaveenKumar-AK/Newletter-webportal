import React, { useEffect, useId, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Trash2, UploadCloud } from 'lucide-react';
import { FormFieldWrapper } from './FormFieldWrapper.jsx';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function FileUpload({
  id: providedId,
  label,
  required = false,
  accept,
  multiple = false,
  maxFiles = 1,
  minSizeBytes = 0,
  maxSizeBytes = 10 * 1024 * 1024,
  helperText,
  error: externalError,
  files: controlledFiles,
  onFilesChange,
  disabled = false,
  className = '',
}) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const inputRef = useRef(null);
  const [internalFiles, setInternalFiles] = useState([]);
  const [localError, setLocalError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [previews, setPreviews] = useState({});

  const activeFiles = controlledFiles !== undefined ? controlledFiles : internalFiles;
  const combinedError = externalError || localError;

  useEffect(() => {
    const nextPreviews = {};
    const urlsToRevoke = [];

    for (const file of activeFiles) {
      if (file?.type?.startsWith('image/') && typeof URL?.createObjectURL === 'function') {
        const url = URL.createObjectURL(file);
        nextPreviews[file.name + file.size] = url;
        urlsToRevoke.push(url);
      }
    }
    setPreviews(nextPreviews);

    return () => {
      if (typeof URL?.revokeObjectURL === 'function') {
        urlsToRevoke.forEach((url) => URL.revokeObjectURL(url));
      }
    };
  }, [activeFiles]);

  const validateAndApplyFiles = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (incoming.length === 0) return;

    const merged = multiple ? [...activeFiles, ...incoming] : [incoming[0]];
    if (merged.length > maxFiles) {
      setLocalError(`Maximum ${maxFiles} ${maxFiles === 1 ? 'file' : 'files'} allowed.`);
      return;
    }

    for (const file of incoming) {
      if (minSizeBytes > 0 && file.size < minSizeBytes) {
        setLocalError(`${file.name} is smaller than the minimum ${formatBytes(minSizeBytes)}.`);
        return;
      }
      if (maxSizeBytes > 0 && file.size > maxSizeBytes) {
        setLocalError(`${file.name} exceeds the maximum ${formatBytes(maxSizeBytes)} limit.`);
        return;
      }
    }

    setLocalError('');
    if (controlledFiles === undefined) {
      setInternalFiles(merged);
    }
    onFilesChange?.(merged);
  };

  const handleRemove = (index) => {
    const updated = activeFiles.filter((_, i) => i !== index);
    setLocalError('');
    if (controlledFiles === undefined) {
      setInternalFiles(updated);
    }
    onFilesChange?.(updated);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <FormFieldWrapper
      id={id}
      label={label}
      required={required}
      helperText={helperText}
      error={combinedError}
      className={className}
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) validateAndApplyFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-70'
            : isDragging
              ? 'border-tce-secondary bg-tce-secondary/5'
              : combinedError
                ? 'border-rose-300 bg-rose-50/40'
                : 'border-slate-300 bg-slate-50/60 hover:border-tce-primary/50'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => validateAndApplyFiles(e.target.files)}
          className="sr-only"
        />

        <UploadCloud className="mx-auto h-8 w-8 text-tce-primary" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-tce-text">
          Drag and drop {multiple ? 'files' : 'a file'} here, or{' '}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-tce-secondary underline-offset-2 hover:underline focus-visible:outline-none"
          >
            browse
          </button>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {accept ? `Accepted: ${accept}` : 'Select supported file'} • Max {formatBytes(maxSizeBytes)}
        </p>
      </div>

      {activeFiles.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Selected files">
          {activeFiles.map((file, idx) => {
            const previewUrl = previews[file.name + file.size];
            const isImage = file?.type?.startsWith('image/');
            return (
              <li
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={file.name}
                      className="h-10 w-10 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-tce-primary/10 text-tce-primary">
                      {isImage ? (
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-tce-text">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove ${file.name}`}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </FormFieldWrapper>
  );
}
