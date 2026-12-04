import { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="scrim modal-wrap" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <h2 className="spacer">{title}</h2>
          <button className="icon" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
