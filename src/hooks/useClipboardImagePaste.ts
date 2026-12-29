import { useEffect, useRef } from 'react';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

/**
 * Extracts image File objects from a browser ClipboardEvent payload.
 */
export function extractImageFilesFromClipboardEvent(
  event: Pick<ClipboardEvent, 'clipboardData'>
): File[] {
  const data = event.clipboardData;
  if (!data) return [];

  const collected: File[] = [];
  const seen = new Set<string>();
  const pushUnique = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const key = `${file.name}:${file.size}:${file.type}`;
    if (seen.has(key)) return;
    seen.add(key);
    collected.push(file);
  };

  if (data.items) {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        pushUnique(item.getAsFile());
      }
    }
  }

  if (data.files && collected.length === 0) {
    for (let i = 0; i < data.files.length; i++) {
      pushUnique(data.files[i]);
    }
  }

  return collected;
}

/**
 * Enables pasting screenshots or copied images directly onto the studio via Ctrl+V / Cmd+V.
 */
export function useClipboardImagePaste(
  onPasteImages: (files: File[]) => void | Promise<void>,
  enabled = true
): void {
  const handlerRef = useRef(onPasteImages);
  handlerRef.current = onPasteImages;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const images = extractImageFilesFromClipboardEvent(event);
      if (images.length === 0) return;
      event.preventDefault();
      void handlerRef.current(images);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [enabled]);
}
