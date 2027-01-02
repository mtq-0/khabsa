/**
 * Small browser differences in one place (Safari / iPad prefixes, APIs missing on plain http or in older browsers).
 */
type WebkitDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
type WebkitEl = HTMLElement & { webkitRequestFullscreen?: () => void };

export function fullscreenElement(): Element | null {
  const d = document as WebkitDoc;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

/** real full screen where the browser allows it (Android, desktops, iPad Safari with its prefix); iPhones have none */
export function enterFullscreen(el: HTMLElement = document.documentElement) {
  const d = document as WebkitDoc;
  if (fullscreenElement()) return;
  try {
    if (d.fullscreenEnabled && el.requestFullscreen) void el.requestFullscreen().catch(() => {});
    else if (d.webkitFullscreenEnabled && (el as WebkitEl).webkitRequestFullscreen) (el as WebkitEl).webkitRequestFullscreen!();
  } catch {
    /* not allowed */
  }
}

export function exitFullscreen() {
  const d = document as WebkitDoc;
  try {
    if (d.fullscreenElement && d.exitFullscreen) void d.exitFullscreen().catch(() => {});
    else if (d.webkitFullscreenElement && d.webkitExitFullscreen) d.webkitExitFullscreen();
  } catch {
    /* already out */
  }
}

/** copy text: the Clipboard API where it exists (https), else the old selection way (http, older WebViews) */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below (Safari refuses after an await, some WebViews have no permission) */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * A ResizeObserver whose work runs in the next animation frame. Resizing a canvas (or anything else that changes layout)
 * inside the observer's own callback makes browsers report "ResizeObserver loop completed with undelivered
 * notifications" (Safari raises it as a page error) and can lay the page out twice per frame. Several sizes in one
 * frame become one call. Returns a ResizeObserver-like object with disconnect().
 */
export class FrameResizeObserver {
  private ro: ResizeObserver;
  private frame = 0;
  constructor(fn: () => void) {
    this.ro = new ResizeObserver(() => {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        fn();
      });
    });
  }
  observe(el: Element) {
    this.ro.observe(el);
  }
  disconnect() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.ro.disconnect();
  }
}
