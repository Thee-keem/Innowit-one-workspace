/**
 * src/hooks/useDismissable.ts
 *
 * Phase 3.1 — Dismissable dropdowns with outside-click and Escape support.
 *
 * Usage:
 *   const ref = useDismissable(open, onDismiss);
 *   return <div ref={ref} className="...">...</div>;
 *
 * Behaviour:
 * - While open is true: registers a pointerdown listener on document (capture phase)
 *   and a keydown listener on document.
 * - Calls onDismiss when a pointerdown occurs outside the ref element.
 * - Calls onDismiss on Escape.
 * - Removes both listeners when open goes false and on unmount.
 * - StrictMode-safe, no new dependencies.
 */

import { useEffect, useRef } from 'react';

export function useDismissable<T extends HTMLElement>(
  open: boolean,
  onDismiss: () => void
): React.RefObject<T | null> {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!open) {
      // Clean up when closing
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      return;
    }

    // Register pointerdown listener in capture phase to detect outside clicks
    function handlePointerDown(event: PointerEvent) {
      // If the clicked element is inside or is the ref element itself, do nothing
      if (ref.current && ref.current.contains(event.target as Node)) {
        return;
      }
      onDismiss();
    }

    // Register Escape key handler
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onDismiss();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onDismiss]);

  return ref;
}