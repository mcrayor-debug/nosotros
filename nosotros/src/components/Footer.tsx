import { useTranslation } from 'react-i18next';

export function Footer({ className }: { className: string }) {
  const { t } = useTranslation();
  return <footer className={`footer ${className}`}>© {new Date().getFullYear()} · {t('footer.by')}</footer>;
}
