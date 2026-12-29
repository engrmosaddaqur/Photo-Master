import { useEffect } from 'react';

/**
 * Invokes `onClose` when the user presses Escape while a modal is active.
 * Always called unconditionally at the top of a modal component to satisfy React Hooks rules.
 */
export function useModalEscape(isOpen: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);
}
