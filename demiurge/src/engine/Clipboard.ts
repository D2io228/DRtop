/** Copies text; falls back to a hidden textarea where the Clipboard API is blocked (iframes). */
export async function copyText(text: string): Promise<boolean> {
  if (!clipboardAllowed()) return copyWithTextarea(text);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithTextarea(text);
  }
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
