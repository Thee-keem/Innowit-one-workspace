import * as React from 'react';
import { createPortal } from 'react-dom';

let portalRoot: HTMLElement | null = null;

function getPortalRoot(): HTMLElement {
  if (portalRoot) return portalRoot;

  portalRoot = document.getElementById('modal-root');
  if (!portalRoot) {
    portalRoot = document.createElement('div');
    portalRoot.id = 'modal-root';
    document.body.appendChild(portalRoot);
  }
  return portalRoot;
}

export function Portal({ children }: { children: React.ReactNode }) {
  const root = getPortalRoot();
  return createPortal(children, root);
}