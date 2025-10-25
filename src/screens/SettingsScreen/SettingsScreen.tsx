import { PlatformColor, ViewStyle, Linking, useColorScheme } from 'react-native';
import { observer } from 'mobx-react-lite';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppStackParamList } from '@/navigators';
import { ListCell, ListSection, SafeAreaScrollView } from '@/components';
import { t } from '@/locales';
import Config from '@/config';
import { Application } from '@/utils';
import { AdvancedSection } from './components/AdvancedSection';
import { AgreementSection } from './components/AgreementSection';
import { ContactSection } from './components/ContactSection';

export const SettingsScreen = observer<NativeStackScreenProps<AppStackParamList, 'Settings'>>(
  (props) => {
    const isDark = useColorScheme() === 'dark';

    return (
      <>
        <SafeAreaScrollView
          style={{
            backgroundColor: isDark
              ? PlatformColor('systemBackground')
              : PlatformColor('secondarySystemBackground'),
          }}
          contentContainerStyle={$contentContainer}
        >
          <ListSection>
            <ListCell
              text={t('settingsScreen.version')}
              rightIcon={null}
              disabled
              RightAccessory={`${Application.version}(${Application.buildNumber})`}
            />
            <ListCell
              text={t('settingsScreen.goodReview')}
              bottomSeparator={false}
              onPress={() => {
                Linking.openURL(
                  `https://apps.apple.com/app/apple-store/id${Config.appId}?action=write-review`,
                );
              }}
            />
          </ListSection>
          <AdvancedSection />
          <AgreementSection />
          <ContactSection />
        </SafeAreaScrollView>
      </>
    );
  },
);

const $contentContainer: ViewStyle = {
  paddingTop: 20,
  paddingHorizontal: 20,
};
