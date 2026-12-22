import type { MouseEvent, ReactNode } from 'react';
import type { IconId } from '../render/icons';
import { Icon } from './Icon';
import { tipProps, type Tip } from './Tooltip';

/** A mouse click must not take keyboard focus, or Space would press the button again. */
function keepFocus(event: MouseEvent): void {
  event.preventDefault();
  // Inside an iframe this also blocked the frame itself from getting the keyboard.
  window.focus();
}

interface ButtonProps {
  tip: Tip;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  /** For toggles and radio-like groups; draws the gold selected state. */
  selected?: boolean;
}

export function Button({ tip, onClick, children, className = '', selected }: ButtonProps) {
  return (
    <button
      type="button"
      className={`button ${className}`}
      aria-label={tip.title}
      aria-pressed={selected}
      onMouseDown={keepFocus}
      onClick={onClick}
      {...tipProps(tip)}
    >
      {children}
    </button>
  );
}

export function IconButton({ icon, ...rest }: Omit<ButtonProps, 'children'> & { icon: IconId }) {
  return (
    <Button {...rest} className={`button-icon ${rest.className ?? ''}`}>
      <Icon id={icon} />
    </Button>
  );
}

interface SwitchProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  cap?: string;
}

/** A whole settings row acts as the switch, so the target is large. */
export function SwitchRow({ label, description, checked, onChange, cap }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="switch-row"
      onMouseDown={keepFocus}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-text">
        <span className="switch-label">
          {label}
          {cap && <Keycap>{cap}</Keycap>}
        </span>
        <span className="switch-desc">{description}</span>
      </span>
      <span className="switch-track">
        <span className="switch-knob" />
      </span>
    </button>
  );
}

export function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="keycap">{children}</kbd>;
}
