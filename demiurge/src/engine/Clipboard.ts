import { t } from './strings';
import type { Toasts } from './Toasts';

/** Copies text; falls back to a hidden textarea where the Clipboard API is blocked (iframes). */
async function copyText(text: string): Promise<boolean> {
  if (!clipboardAllowed()) return copyWithTextarea(text);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithTextarea(text);
  }
}

/** Copies, and says whether it worked. */
export async function copyAndTell(toasts: Toasts, text: string, done: string): Promise<void> {
  const copied = await copyText(text);
  toasts.push({ key: done, icon: copied ? 'copy' : 'warning', tone: copied ? 'success' : 'warning', text: () => (copied ? done : t('toast.copyFailed')) });
}

interface PolicyDocument extends Document {
  featurePolicy?: { allowsFeature(name: string): boolean };
}

/** Asking first avoids the warning Chrome logs when a blocked API is called. */
function clipboardAllowed(): boolean {
  const policy = (document as PolicyDocument).featurePolicy;
  return policy?.allowsFeature('clipboard-write') ?? true;
}

function copyWithTextarea(text: string): boolean {
  const focused = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.append(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  if (focused instanceof HTMLElement) focused.focus();
  return copied;
}
