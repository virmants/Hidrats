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
