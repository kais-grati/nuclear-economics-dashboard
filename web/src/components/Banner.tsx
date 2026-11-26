import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';

export function Banner() {
  const { t } = useTranslation();
  return (
    <div
      role="note"
      aria-label={t('banner.label')}
      className="border-b border-warn-border bg-warn-soft text-warn"
    >
      <div className="shell flex items-start gap-2 py-1.5">
        <Icon name="alert-triangle" size={15} className="mt-[1px] shrink-0" />
        <p className="text-xs font-medium leading-[18px]">{t('banner.text')}</p>
      </div>
    </div>
  );
}
