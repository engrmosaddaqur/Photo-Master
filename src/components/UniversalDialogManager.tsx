import React, { useEffect } from 'react';

const INTERACTIVE_SELECTOR = [
  'button',
  'input',
  'select',
  'textarea',
  'a',
  'label',
  'option',
  'summary',
  '[role="button"]',
  '[role="slider"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="listbox"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[contenteditable="true"]',
  '[data-no-dialog-drag="true"]',
].join(',');

let globalDialogZCounter = 60;

function isFixedOverlay(el: HTMLElement): boolean {
  const cls = el.className;
  if (typeof cls !== 'string') return false;
  if (el.dataset.dialogOverlay === 'true') return true;
  if (!cls.includes('fixed') || !cls.includes('inset-0')) return false;
  // Ignore pointer-events-none background/guide overlays
  if (cls.includes('pointer-events-none')) return false;
  return (
    cls.includes('z-40') ||
    cls.includes('z-50') ||
    cls.includes('z-[5') ||
    cls.includes('z-[6') ||
    cls.includes('z-[7') ||
    cls.includes('z-[8') ||
    cls.includes('z-[9')
  );
}

function isFullscreenSurface(card: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0 || vh <= 0) return false;
  const rect = card.getBoundingClientRect();
  return rect.width >= vw - 12 && rect.height >= vh - 12;
}

function findDraggableWindow(target: HTMLElement): { card: HTMLElement; overlay: HTMLElement | null } | null {
  // 1. Explicit drag handle or dialog window
  const explicitCard = target.closest<HTMLElement>('[data-dialog-window="true"], [data-floating-panel="true"]');
  if (explicitCard) {
    const overlay = explicitCard.closest<HTMLElement>('[data-dialog-overlay="true"]');
    return { card: explicitCard, overlay };
  }

  // 2. Popover / floating role="dialog" (not fixed inset-0 backdrop)
  const roleDialog = target.closest<HTMLElement>('[role="dialog"]');
  if (roleDialog) {
    if (isFixedOverlay(roleDialog)) {
      const inner = Array.from(roleDialog.children).find(
        (c): c is HTMLElement => c instanceof HTMLElement && c.tagName !== 'INPUT'
      );
      if (inner && !isFullscreenSurface(inner)) {
        return { card: inner, overlay: roleDialog };
      }
      return null;
    }
    if (!isFullscreenSurface(roleDialog)) {
      const parentOverlay = roleDialog.parentElement && isFixedOverlay(roleDialog.parentElement)
        ? roleDialog.parentElement
        : null;
      return { card: roleDialog, overlay: parentOverlay };
    }
  }

  // 3. Any modal card inside a fixed inset-0 overlay (covers all 25+ studio modals automatically)
  let node: HTMLElement | null = target;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (parent && isFixedOverlay(parent)) {
      if (node.tagName === 'INPUT' || isFullscreenSurface(node)) return null;
      return { card: node, overlay: parent };
    }
    node = parent;
  }

  return null;
}

function isInDragZone(target: HTMLElement, card: HTMLElement, clientY: number): boolean {
  // Explicit handle always wins
  const explicitHandle = target.closest<HTMLElement>('[data-dialog-drag-handle="true"], .pm-dialog-handle');
  if (explicitHandle && card.contains(explicitHandle)) return true;

  // Otherwise allow dragging from the first header bar child or top 56px band of the dialog
  const cardRect = card.getBoundingClientRect();
  if (cardRect.width > 0 && clientY >= cardRect.top && clientY <= cardRect.top + 56) {
    return true;
  }

  const firstChild = card.firstElementChild;
  if (firstChild instanceof HTMLElement && firstChild.contains(target)) {
    const h = firstChild.getBoundingClientRect().height;
    if (h > 0 && h <= 96) return true;
  }

  return false;
}

function getCardOffset(card: HTMLElement): { x: number; y: number } {
  const x = parseFloat(card.dataset.pmOffsetX ?? '0');
  const y = parseFloat(card.dataset.pmOffsetY ?? '0');
  return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
}

function setCardOffset(card: HTMLElement, x: number, y: number): void {
  card.dataset.pmOffsetX = String(Math.round(x));
  card.dataset.pmOffsetY = String(Math.round(y));
  if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
    card.style.transform = '';
    card.classList.remove('pm-dialog-dragged');
  } else {
    card.classList.add('pm-dialog-dragged');
    card.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }
}

function clampOffset(
  card: HTMLElement,
  desiredX: number,
  desiredY: number,
  startRect: DOMRect,
  startOffsetX: number,
  startOffsetY: number
): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0 || vh <= 0 || startRect.width <= 0 || startRect.height <= 0) {
    return { x: desiredX, y: desiredY };
  }

  // Base (untranslated) bounding box of the card
  const baseLeft = startRect.left - startOffsetX;
  const baseTop = startRect.top - startOffsetY;
  const baseRight = baseLeft + startRect.width;
  const baseBottom = baseTop + startRect.height;

  // Keep at least 100px visible horizontally and header bar visible vertically
  const minVisibleX = Math.min(100, startRect.width * 0.4);
  const minX = minVisibleX - baseRight;
  const maxX = vw - minVisibleX - baseLeft;
  const minY = -baseTop + 4;
  const maxY = vh - 44 - baseTop;

  // Respect explicit overflow safety
  void card;
  return {
    x: Math.max(minX, Math.min(maxX, desiredX)),
    y: Math.max(minY, Math.min(maxY, desiredY)),
  };
}

function annotateDialogHeaders(): void {
  const overlays = document.querySelectorAll<HTMLElement>(
    '[data-dialog-overlay="true"], div.fixed.inset-0, [data-dialog-window="true"], [data-floating-panel="true"]'
  );
  overlays.forEach((el) => {
    let card: HTMLElement | null = null;
    if (el.dataset.dialogWindow === 'true' || el.dataset.floatingPanel === 'true') {
      card = el;
    } else if (isFixedOverlay(el)) {
      const inner = Array.from(el.children).find(
        (c): c is HTMLElement => c instanceof HTMLElement && c.tagName !== 'INPUT'
      );
      if (inner && !isFullscreenSurface(inner)) {
        card = inner;
      }
    }
    if (!card) return;
    const header = card.querySelector<HTMLElement>('[data-dialog-drag-handle="true"]') ?? card.firstElementChild;
    if (header instanceof HTMLElement && !header.classList.contains('pm-dialog-handle')) {
      const rect = header.getBoundingClientRect();
      if (rect.height > 0 && rect.height <= 96) {
        header.classList.add('pm-dialog-handle');
        if (!header.getAttribute('title')) {
          header.setAttribute('title', 'Click and hold left mouse button to move · Double-click to center');
        }
      }
    }
  });
}

/**
 * Global zero-UI manager that makes every dialog box and floating window in
 * PHOTO MASTER moveable by clicking and holding the left mouse button on its header bar.
 */
export const UniversalDialogManager: React.FC = () => {
  useEffect(() => {
    let activeDrag: {
      card: HTMLElement;
      startMouseX: number;
      startMouseY: number;
      startOffsetX: number;
      startOffsetY: number;
      startRect: DOMRect;
      moved: boolean;
    } | null = null;
    let suppressNextClick = false;

    const onMouseDown = (e: MouseEvent) => {
      // Only left mouse button initiates drag
      if (e.button !== 0) return;
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;

      const found = findDraggableWindow(target);
      if (!found) return;

      // Focus stacking when clicking inside any dialog window
      const stackTarget = found.overlay ?? found.card;
      if (stackTarget && stackTarget.dataset.dialogOverlay !== 'fixed-locked') {
        globalDialogZCounter = Math.min(999, globalDialogZCounter + 1);
        if (found.overlay && document.querySelectorAll('[data-dialog-overlay="true"], div.fixed.inset-0.z-50').length > 1) {
          stackTarget.style.zIndex = String(globalDialogZCounter);
        }
      }

      // Do not hijack clicks on interactive controls
      if (target.closest(INTERACTIVE_SELECTOR)) return;

      if (!isInDragZone(target, found.card, e.clientY)) return;

      const { x, y } = getCardOffset(found.card);
      activeDrag = {
        card: found.card,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        startOffsetX: x,
        startOffsetY: y,
        startRect: found.card.getBoundingClientRect(),
        moved: false,
      };
      document.body.classList.add('pm-dialog-dragging');
      e.preventDefault();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!activeDrag) return;
      const dx = e.clientX - activeDrag.startMouseX;
      const dy = e.clientY - activeDrag.startMouseY;
      if (!activeDrag.moved && Math.hypot(dx, dy) < 2) return;
      activeDrag.moved = true;
      const clamped = clampOffset(
        activeDrag.card,
        activeDrag.startOffsetX + dx,
        activeDrag.startOffsetY + dy,
        activeDrag.startRect,
        activeDrag.startOffsetX,
        activeDrag.startOffsetY
      );
      setCardOffset(activeDrag.card, clamped.x, clamped.y);
    };

    const endDrag = () => {
      if (!activeDrag) return;
      if (activeDrag.moved) {
        suppressNextClick = true;
        window.setTimeout(() => {
          suppressNextClick = false;
        }, 120);
      }
      activeDrag = null;
      document.body.classList.remove('pm-dialog-dragging');
    };

    const onClickCapture = (e: MouseEvent) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        e.stopPropagation();
        e.preventDefault();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest(INTERACTIVE_SELECTOR)) return;
      const found = findDraggableWindow(target);
      if (!found) return;
      if (!isInDragZone(target, found.card, e.clientY)) return;
      setCardOffset(found.card, 0, 0);
    };

    const onResize = () => {
      const dragged = document.querySelectorAll<HTMLElement>('.pm-dialog-dragged');
      dragged.forEach((card) => {
        const { x, y } = getCardOffset(card);
        const clamped = clampOffset(card, x, y, card.getBoundingClientRect(), x, y);
        setCardOffset(card, clamped.x, clamped.y);
      });
    };

    let rafId = 0;
    const scheduleAnnotate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        annotateDialogHeaders();
      });
    };

    const observer = new MutationObserver(scheduleAnnotate);
    observer.observe(document.body, { childList: true, subtree: true });
    annotateDialogHeaders();

    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', endDrag, true);
    window.addEventListener('blur', endDrag);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('dblclick', onDoubleClick, true);
    window.addEventListener('resize', onResize);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      document.body.classList.remove('pm-dialog-dragging');
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', endDrag, true);
      window.removeEventListener('blur', endDrag);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('dblclick', onDoubleClick, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return null;
};
