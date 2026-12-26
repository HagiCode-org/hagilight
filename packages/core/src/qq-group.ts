// The QQ group call to action for site heroes: a pill that shows the group number and opens a group
// card (QR code, copy, join). Framework-agnostic: `renderQqGroup` returns the markup and
// `installQqGroup` adds one delegated listener. Open, close and light dismiss are the native Popover
// API, so the card and its join link work before (and without) the script. Styles: ../qq-group.css.
// Browser-safe: no Node imports.

import { QQ_GROUP_QR, QQ_ICON_PATH } from './qq-group-qr.js';
import { normalizeSiteLocale } from './site-locale.js';

export type QqGroupId = 'main' | 'mods';

export const QQ_GROUPS = {
  /** The HagiCode user group. */
  main: { number: '610394020', joinUrl: QQ_GROUP_QR.main.url },
  /** "Mods from hagicode": SuperDucky and ModSift only. */
  mods: { number: '755123281', joinUrl: QQ_GROUP_QR.mods.url },
} as const satisfies Record<QqGroupId, { number: string; joinUrl: string }>;

export interface QqGroupCopy {
  /** Precedes the number in the pill and labels it in the card. */
  group: string;
  mainTitle: string;
  copy: string;
  copied: string;
  copyFailed: string;
  join: string;
  scan: string;
  close: string;
}

const text = (
  group: string,
  mainTitle: string,
  copy: string,
  copied: string,
  copyFailed: string,
  join: string,
  scan: string,
  close: string,
): QqGroupCopy => ({ group, mainTitle, copy, copied, copyFailed, join, scan, close });

export const QQ_GROUP_COPY: Readonly<Record<string, QqGroupCopy>> = {
  'zh-CN': text('QQ 群', 'HagiCode 交流群', '复制群号', '已复制', '复制失败，请手动复制群号', '加入 QQ 群', '手机 QQ 扫码加群', '关闭'),
  'zh-Hant': text('QQ 群', 'HagiCode 交流群', '複製群號', '已複製', '複製失敗，請手動複製群號', '加入 QQ 群', '手機 QQ 掃碼加群', '關閉'),
  'en-US': text('QQ Group', 'HagiCode community', 'Copy number', 'Copied', 'Copy failed. Select the number and copy it.', 'Join in QQ', 'Scan with QQ on your phone', 'Close'),
  'ja-JP': text('QQ グループ', 'HagiCode コミュニティ', '番号をコピー', 'コピーしました', 'コピーできません。番号を選択してコピーしてください', 'QQ で参加', 'スマホの QQ でスキャン', '閉じる'),
  'ko-KR': text('QQ 그룹', 'HagiCode 커뮤니티', '번호 복사', '복사됨', '복사하지 못했습니다. 번호를 직접 복사하세요', 'QQ로 참여', '휴대폰 QQ로 스캔', '닫기'),
  'de-DE': text('QQ-Gruppe', 'HagiCode-Community', 'Nummer kopieren', 'Kopiert', 'Kopieren fehlgeschlagen. Nummer markieren und kopieren.', 'In QQ beitreten', 'Mit QQ auf dem Handy scannen', 'Schließen'),
  'fr-FR': text('Groupe QQ', 'Communauté HagiCode', 'Copier le numéro', 'Copié', 'Échec de la copie. Sélectionnez le numéro et copiez-le.', 'Rejoindre sur QQ', 'Scannez avec QQ sur mobile', 'Fermer'),
  'es-ES': text('Grupo QQ', 'Comunidad HagiCode', 'Copiar número', 'Copiado', 'No se pudo copiar. Selecciona el número y cópialo.', 'Unirse en QQ', 'Escanea con QQ en el móvil', 'Cerrar'),
  'pt-BR': text('Grupo QQ', 'Comunidade HagiCode', 'Copiar número', 'Copiado', 'Falha ao copiar. Selecione o número e copie.', 'Entrar pelo QQ', 'Escaneie com o QQ no celular', 'Fechar'),
  'ru-RU': text('Группа QQ', 'Сообщество HagiCode', 'Скопировать номер', 'Скопировано', 'Не удалось скопировать. Выделите номер и скопируйте.', 'Вступить в QQ', 'Сканируйте в QQ на телефоне', 'Закрыть'),
};

export interface QqGroupOptions {
  /** Defaults to `main`. */
  group?: QqGroupId;
  locale?: string | null;
  /** Distinguishes several instances of one group on a page. Defaults to `hero`. */
  id?: string;
}

const icon = (className: string, body: string, viewBox = '0 0 24 24') =>
  `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

export function renderQqGroup({ group = 'main', locale, id = 'hero' }: QqGroupOptions = {}): string {
  const siteLocale = normalizeSiteLocale(locale);
  const copy = QQ_GROUP_COPY[siteLocale]!;
  const { number, joinUrl } = QQ_GROUPS[group];
  const qr = QQ_GROUP_QR[group];
  const cardId = `hagilight-qq-${group}-${id.replace(/[^\w-]/g, '-')}`;
  const title = group === 'mods' ? 'Mods from hagicode' : copy.mainTitle;
  // Four modules of quiet zone around the code.
  const view = `-4 -4 ${qr.size + 8} ${qr.size + 8}`;

  return (
    `<div class="hagilight-qq not-content" lang="${siteLocale}" data-hagilight-qq="${group}" data-hagilight-lightbox="off">` +
    `<button type="button" class="hagilight-qq__trigger" popovertarget="${cardId}" aria-haspopup="dialog">` +
    icon('hagilight-qq__icon', `<path d="${QQ_ICON_PATH}"/>`) +
    `<span>${copy.group} <span class="hagilight-qq__pill-number">${number}</span></span>` +
    icon('hagilight-qq__chevron', '<path d="M7 10l5 5 5-5"/>') +
    `</button>` +
    `<div class="hagilight-qq__card" id="${cardId}" popover role="dialog" aria-labelledby="${cardId}-title" tabindex="-1">` +
    `<div class="hagilight-qq__qr">` +
    icon('hagilight-qq__code', `<path d="${qr.path}"/>`, view) +
    `<span class="hagilight-qq__scan">${copy.scan}</span>` +
    `</div>` +
    `<div class="hagilight-qq__body">` +
    `<strong class="hagilight-qq__title" id="${cardId}-title">${title}</strong>` +
    `<span class="hagilight-qq__label">${copy.group}</span>` +
    `<span class="hagilight-qq__number">${number}</span>` +
    `<button type="button" class="hagilight-qq__copy" data-qq-copy="${number}" data-copied="${copy.copied}" data-failed="${copy.copyFailed}">${copy.copy}</button>` +
    `<a class="hagilight-qq__join" href="${joinUrl}" target="_blank" rel="noopener noreferrer">${copy.join}</a>` +
    `<span class="hagilight-qq__status" role="status"></span>` +
    `</div>` +
    `<button type="button" class="hagilight-qq__close" popovertarget="${cardId}" popovertargetaction="hide" aria-label="${copy.close}">` +
    icon('hagilight-qq__x', '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>') +
    `</button>` +
    `</div>` +
    `<noscript><style>.hagilight-qq__copy{display:none!important}</style></noscript>` +
    `</div>`
  );
}

const EDGE = 8;
const GAP = 10;
const clamp = (value: number, max: number) => Math.min(Math.max(value, EDGE), Math.max(EDGE, max));

/** Where the card goes: under the trigger, or above it when only that side has room. */
export function placeQqCard(
  trigger: { left: number; top: number; bottom: number },
  card: { width: number; height: number },
  viewport: { width: number; height: number },
): { x: number; y: number } {
  const x = clamp(trigger.left, viewport.width - card.width - EDGE);
  const below = trigger.bottom + GAP;
  const above = trigger.top - GAP - card.height;
  const fitsBelow = below + card.height <= viewport.height - EDGE;
  return { x, y: clamp(!fitsBelow && above >= EDGE ? above : below, viewport.height - card.height - EDGE) };
}

function position(trigger: HTMLElement, card: HTMLElement): void {
  const { x, y } = placeQqCard(
    trigger.getBoundingClientRect(),
    { width: card.offsetWidth, height: card.offsetHeight },
    { width: document.documentElement.clientWidth, height: window.innerHeight },
  );
  card.style.setProperty('--qq-x', `${Math.round(x)}px`);
  card.style.setProperty('--qq-y', `${Math.round(y)}px`);
}

/** The pill grows into the card and its number travels to the large number. */
function morph(trigger: HTMLElement, card: HTMLElement): void {
  if (!card.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const timing: KeyframeAnimationOptions = { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
  const from = trigger.getBoundingClientRect();
  const to = card.getBoundingClientRect();
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const right = Math.max(0, to.width - from.width);
  const bottom = Math.max(0, to.height - from.height);
  const radius = getComputedStyle(card).borderTopLeftRadius;
  const start = trigger.querySelector('.hagilight-qq__pill-number')?.getBoundingClientRect();
  const number = card.querySelector<HTMLElement>('.hagilight-qq__number');
  const end = number?.getBoundingClientRect();

  card.animate(
    [
      { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0 ${right}px ${bottom}px 0 round ${from.height / 2}px)` },
      { transform: 'none', clipPath: `inset(0 0 0 0 round ${radius})` },
    ],
    timing,
  );
  if (number && start && end && end.height) {
    const scale = start.height / end.height;
    number.animate(
      [
        { transform: `translate(${start.left - end.left - dx}px, ${start.top - end.top - dy}px) scale(${scale})` },
        { transform: 'none' },
      ],
      timing,
    );
  }
  for (const part of card.querySelectorAll<HTMLElement>('.hagilight-qq__qr, .hagilight-qq__body > :not(.hagilight-qq__number), .hagilight-qq__close')) {
    part.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], { ...timing, easing: 'ease-out' });
  }
}

function open(trigger: HTMLElement, card: HTMLElement): void {
  card.showPopover();
  card.dataset.placed = '';
  position(trigger, card);
  morph(trigger, card);
  card.focus({ preventScroll: true });

  const follow = () => position(trigger, card);
  const stop = (event: Event) => {
    if ((event as ToggleEvent).newState !== 'closed') return;
    window.removeEventListener('scroll', follow, true);
    window.removeEventListener('resize', follow);
    card.removeEventListener('toggle', stop);
  };
  window.addEventListener('scroll', follow, { capture: true, passive: true });
  window.addEventListener('resize', follow);
  card.addEventListener('toggle', stop);
}

const copyTimers = new WeakMap<HTMLElement, number>();

async function copyNumber(button: HTMLElement): Promise<void> {
  const card = button.closest<HTMLElement>('.hagilight-qq__card');
  const number = card?.querySelector<HTMLElement>('.hagilight-qq__number');
  const status = card?.querySelector<HTMLElement>('.hagilight-qq__status');
  if (!number || !status) return;
  button.dataset.label ??= button.textContent ?? '';
  let copied = true;
  try {
    await navigator.clipboard.writeText(button.dataset.qqCopy!);
  } catch {
    // No clipboard API (plain HTTP) or permission refused: select the number and try the legacy command.
    window.getSelection()?.selectAllChildren(number);
    copied = document.execCommand('copy');
  }
  status.textContent = copied ? '' : button.dataset.failed!;
  if (!copied) return;
  button.textContent = button.dataset.copied!;
  status.textContent = button.dataset.copied!;
  status.dataset.quiet = '';
  button.dataset.state = 'copied';
  window.clearTimeout(copyTimers.get(button));
  copyTimers.set(button, window.setTimeout(() => {
    button.textContent = button.dataset.label!;
    status.textContent = '';
    delete button.dataset.state;
  }, 2000));
}

function onClick(event: Event): void {
  const target = event.target as Element | null;
  const copy = target?.closest<HTMLElement>('[data-qq-copy]');
  if (copy) {
    void copyNumber(copy);
    return;
  }
  const trigger = target?.closest<HTMLElement>('.hagilight-qq__trigger');
  const card = trigger && document.getElementById(trigger.getAttribute('popovertarget') ?? '');
  if (!trigger || !card) return;
  event.preventDefault();
  // A browser without popovers goes straight to the join page.
  if (!card.showPopover) window.open(card.querySelector<HTMLAnchorElement>('.hagilight-qq__join')!.href, '_blank', 'noopener');
  else if (card.matches(':popover-open')) card.hidePopover();
  else open(trigger, card);
}

let installed = false;

/** One document-level listener, so it also covers markup rendered later. Safe to call repeatedly. */
export function installQqGroup(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('click', onClick);
}
