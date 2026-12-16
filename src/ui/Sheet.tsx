import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { lv } from '../i18n/lv'

/** Bottom sheet, like the iOS modal sheet. Rendered on <body> so it sits above the tab bar. */
export function Sheet({
  title,
  onClose,
  action,
  children,
}: {
  title: string
  onClose: () => void
  /** Right-hand button, usually "Saglabāt". */
  action?: { label: string; onClick: () => void; disabled?: boolean }
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-header">
          <button type="button" className="text-button" onClick={onClose}>
            {lv.common.cancel}
          </button>
          <h2 className="sheet-title">{title}</h2>
          {action ? (
            <button
              type="button"
              className="text-button strong"
              onClick={action.onClick}
              disabled={action.disabled}
            >
              {action.label}
            </button>
          ) : (
            <span className="sheet-spacer" />
          )}
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** iOS-style alert: a short question with two buttons. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = lv.common.confirm,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return createPortal(
    <div className="dialog-backdrop" onClick={onCancel}>
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="dialog-title">{title}</h2>
        <p className="dialog-message">{message}</p>
        <div className="dialog-buttons">
          <button type="button" onClick={onCancel}>
            {lv.common.cancel}
          </button>
          <button type="button" className="strong" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
