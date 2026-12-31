/**
 * Behaviour for `<details>` menus: one open at a time, outside click and Escape close,
 * Escape returns focus to the summary. Delegated, so later markup is covered. Returns the cleanup.
 */
export function attachMenus(selector = 'details[data-hagilight-menu]'): () => void {
  const closeAll = (except?: Element | null) => {
    document.querySelectorAll<HTMLDetailsElement>(`${selector}[open]`).forEach((menu) => {
      if (menu !== except) menu.open = false;
    });
  };
  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    const menu = target?.closest?.(selector);
    // Following a link closes its menu too: an in-page anchor would otherwise leave it covering the target.
    closeAll(target?.closest?.('a') ? null : menu);
  };
  const onFocus = (event: FocusEvent) => closeAll((event.target as Element | null)?.closest?.(selector));
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    const open = document.querySelector(`${selector}[open]`);
    if (!open) return;
    closeAll();
    open.querySelector('summary')?.focus();
  };
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  document.addEventListener('focusin', onFocus);
  return () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('focusin', onFocus);
  };
}
