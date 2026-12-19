import React, { useCallback, useRef, useState } from 'react';
import { AlertCircle, Loader2, UploadCloud } from 'lucide-react';
import type { ParseProgress } from '../types/rag';

interface FileDropzoneProps {
  onFileSelected: (file: File) => void;
  isProcessing: boolean;
  progress: ParseProgress | null;
  error: string | null;
  compact?: boolean;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  onFileSelected,
  isProcessing,
  progress,
  error,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0 || isProcessing) return;
      onFileSelected(files[0]);
      if (inputRef.current) inputRef.current.value = '';
    },
    [isProcessing, onFileSelected]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="dropzone-wrapper">
      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${compact ? 'dropzone-compact' : ''} ${
          isDragging ? 'is-dragging' : ''
        } ${isProcessing ? 'is-processing' : ''}`}
        onClick={() => !isProcessing && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Upload PDF or TXT file"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          className="visually-hidden"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={isProcessing}
        />

        {isProcessing ? (
          <div className="dropzone-content">
            <Loader2 size={compact ? 20 : 28} className="spin accent-icon" />
            <div className="dropzone-title">
              {progress?.status || 'Processing document...'}
            </div>
            <div className="progress-track" aria-hidden="true">
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, Math.max(5, progress?.percent ?? 10))}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="dropzone-content">
            <div className="dropzone-icon-wrap" aria-hidden="true">
              <UploadCloud size={compact ? 18 : 26} />
            </div>
            <div className="dropzone-title">
              {isDragging
                ? 'Drop your file here'
                : compact
                ? 'Replace with another PDF or TXT'
                : 'Drag & drop a PDF or TXT file'}
            </div>
            <div className="dropzone-subtitle">
              or <span className="link-accent">browse from your device</span> · Max 25 MB ·
              Parsed 100% locally
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="inline-alert is-error" role="alert">
          <AlertCircle size={15} className="alert-icon" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
