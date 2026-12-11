import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { WIDGETS } from '../../../../Widgets/widgetCatalog';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
} from '../../SettingsList';

export default function Widgets({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { widgets } = usePhoneUiConfigStore();

  return (
    <SettingsPage title={t('widgets.settings')} onBack={onBack}>
      <SettingsSection label={t('widgets.homeScreen')}>
        <SettingsGroup>
          {WIDGETS.map(({ id, icon, label }) => (
            <SettingsItem
              key={id}
              label={t(label)}
              icon={<SettingsGlyph icon={icon} from="#6089ff" to="#4559cb" />}
              right={
                <PillSwitch
                  aria-label={t(label)}
                  size="sm"
                  checked={widgets[id]}
                  onChange={(event) =>
                    updatePhoneUiConfig({
                      widgets: { ...widgets, [id]: event.currentTarget.checked },
                    })
                  }
                />
              }
            />
          ))}
        </SettingsGroup>
      </SettingsSection>
    </SettingsPage>
  );
}
