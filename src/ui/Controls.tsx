import { useId, type ReactNode } from 'react'

/** A labelled text input that sits in a grouped-list row. */
export function TextRow({
  label,
  value,
  onChange,
  placeholder,
  suffix,
  inputMode,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  suffix?: string
  /** "decimal" shows the number keypad with a decimal key. Both "," and "." are accepted. */
  inputMode?: 'decimal' | 'text' | 'numeric'
  autoFocus?: boolean
}) {
  const id = useId()
  return (
    <label className="row field-row" htmlFor={id}>
      <span className="field-label">{label}</span>
      <input
        id={id}
        className="field-input"
        value={value}
        placeholder={placeholder}
        inputMode={inputMode ?? 'text'}
        autoComplete="off"
        autoCorrect="off"
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      {suffix ? <span className="secondary field-suffix">{suffix}</span> : null}
    </label>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <div className="row">
      <span className="grow">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className="switch"
        onClick={() => onChange(!checked)}
      />
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Small grey explanation under a group. A message here is calm, never red. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="group-footer">{children}</p>
}

/** A small coloured camera, drawn here so it looks the same on every phone. */
export function CameraIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M9 4h6l1.4 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.6z" fill="#e8a33d" />
      <circle cx="12" cy="13" r="4.6" fill="#fff" />
      <circle cx="12" cy="13" r="3" fill="#2f7fd1" />
      <circle cx="18.2" cy="9" r="1" fill="#fff" />
    </svg>
  )
}
