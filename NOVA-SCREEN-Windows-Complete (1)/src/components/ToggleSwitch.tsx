interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  onLabel?: string;
  offLabel?: string;
  disabled?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  onLabel = 'ON',
  offLabel = 'OFF',
  disabled = false,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[26px] w-[58px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nova-accent)] disabled:cursor-not-allowed disabled:opacity-45 ${
        checked
          ? 'border-transparent bg-[var(--nova-accent)] text-[var(--nova-accent-ink)]'
          : 'border-[var(--nova-border-strong)] bg-black/25 text-[var(--nova-text-muted)] dark:bg-black/40'
      }`}
    >
      <span
        className={`pointer-events-none absolute text-[10px] font-bold tracking-wide select-none ${
          checked ? 'left-2' : 'right-2'
        }`}
      >
        {checked ? onLabel : offLabel}
      </span>
      <span
        className={`pointer-events-none inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[35px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}
