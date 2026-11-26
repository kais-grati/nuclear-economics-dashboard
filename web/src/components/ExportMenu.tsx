import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import {
  buildResultsCsv,
  copyToClipboard,
  downloadCsv,
  downloadJson,
  printPage,
  resultsFilename,
} from '../lib/export';
import { buildScenario, SCENARIO_FILENAME } from '../lib/scenario';
import { buildShareUrl } from '../lib/urlState';
import { MenuButton } from './Menu';

export function ExportMenu({ align = 'right' }: { align?: 'left' | 'right' }) {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  const preset = useCaseStore((state) => state.preset);
  const financing = useCaseStore((state) => state.financing);
  const priceScenario = useCaseStore((state) => state.priceScenario);
  const targetPrice = useCaseStore((state) => state.targetPrice);
  const overrides = useCaseStore((state) => state.overrides);
  const locale = useCaseStore((state) => state.locale);
  const pushNotice = useCaseStore((state) => state.pushNotice);
  const loadScenarioFile = useCaseStore((state) => state.loadScenarioFile);
  const fileRef = useRef<HTMLInputElement>(null);

  const saveScenario = () => {
    const scenario = buildScenario({
      preset,
      financing,
      priceScenario,
      targetPrice,
      overrides,
      disclaimer: t('banner.text'),
    });
    downloadJson(SCENARIO_FILENAME, scenario);
    pushNotice('success', 'exportMenu.downloadSuccess');
  };

  const saveResultsCsv = () => {
    if (!result) {
      pushNotice('error', 'exportMenu.noData');
      return;
    }
    downloadCsv(
      resultsFilename(result, locale),
      buildResultsCsv(result, locale),
      t('banner.text'),
    );
    pushNotice('success', 'exportMenu.downloadSuccess');
  };

  const copyLink = async () => {
    try {
      const url = buildShareUrl({ preset, financing, priceScenario, targetPrice, overrides });
      await copyToClipboard(url);
      pushNotice('success', 'exportMenu.copySuccess');
    } catch {
      pushNotice('error', 'exportMenu.copyError');
    }
  };

  const onFileChosen = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const outcome = await loadScenarioFile(text);
      if (outcome.ok) {
        pushNotice('success', 'exportMenu.loadSuccess');
      } else {
        const key = outcome.code.startsWith('scenario') ? `errors.${outcome.code}` : 'errors.scenarioInvalid';
        const message = t(key, { key: outcome.detail ?? '', message: outcome.detail ?? '' });
        pushNotice('error', 'exportMenu.loadError', { message });
      }
    } catch {
      pushNotice('error', 'exportMenu.loadError', { message: t('errors.scenarioInvalid') });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void onFileChosen(event.target.files?.[0])}
      />
      <MenuButton
        label={t('casebar.export')}
        ariaLabel={t('exportMenu.label')}
        icon="download"
        items={[
          {
            key: 'print',
            label: t('exportMenu.print'),
            icon: 'printer',
            disabled: !result,
            onSelect: () => window.setTimeout(printPage, 60),
          },
          {
            key: 'csv-results',
            label: t('exportMenu.csvResults'),
            icon: 'file-json',
            disabled: !result,
            onSelect: saveResultsCsv,
          },
          {
            key: 'save-scenario',
            label: t('exportMenu.caseJson'),
            icon: 'download',
            separatorBefore: true,
            disabled: !defaults,
            onSelect: saveScenario,
          },
          {
            key: 'load-scenario',
            label: t('exportMenu.loadScenario'),
            icon: 'upload',
            disabled: !defaults,
            onSelect: () => fileRef.current?.click(),
          },
          {
            key: 'copy-link',
            label: t('exportMenu.copyLink'),
            icon: 'copy',
            separatorBefore: true,
            onSelect: () => void copyLink(),
          },
        ]}
        variant="secondary"
        align={align}
      />
    </>
  );
}
