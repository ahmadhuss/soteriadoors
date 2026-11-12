"use client";

import { useId, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import styles from "./FileUpload.module.css";

interface FileUploadProps {
  label: string;
  accept: string;
  maxBytes: number;
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
  disabled?: boolean;
  progress?: number | null;
}

const formatSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** File picker + drag-and-drop. Client-side checks are a convenience; the API re-validates type, size and content. */
export function FileUpload({ label, accept, maxBytes, file, onChange, error, disabled, progress }: FileUploadProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  function pick(next: File | null) {
    setLocalError(null);
    if (next && next.size > maxBytes) {
      setLocalError(`File is too large (max ${formatSize(maxBytes)}).`);
      onChange(null);
      return;
    }
    onChange(next);
  }

  const shownError = error ?? localError;
  return (
    <div className={styles.wrapper}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div
        className={`${styles.zone} ${dragging ? styles.dragging : ""} ${shownError ? styles.invalid : ""} ${disabled ? styles.disabled : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) pick(e.dataTransfer.files?.[0] ?? null);
        }}
      >
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept={accept}
          className={styles.input}
          disabled={disabled}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          aria-describedby={`${id}-hint`}
        />
        {file ? (
          <div className={styles.selected}>
            <FileUp size={18} aria-hidden />
            <span className={styles.name}>{file.name}</span>
            <span className={styles.size}>{formatSize(file.size)}</span>
            {!disabled ? (
              <button
                type="button"
                className={styles.clear}
                onClick={() => {
                  pick(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                aria-label="Remove selected file"
              >
                <X size={16} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : (
          <label htmlFor={id} className={styles.prompt}>
            <FileUp size={20} aria-hidden />
            <span>
              <strong>Choose a file</strong> or drag it here
            </span>
          </label>
        )}
        {progress !== null && progress !== undefined ? (
          <div className={styles.progress} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progress}%` }} />
          </div>
        ) : null}
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        PDF, PNG or JPEG · max {formatSize(maxBytes)}
      </p>
      {shownError ? (
        <p className={styles.error} role="alert">
          {shownError}
        </p>
      ) : null}
    </div>
  );
}
