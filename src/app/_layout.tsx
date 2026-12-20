import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { CatalogGate } from '@/components/catalog-gate';
import { IntroGuide } from '@/components/intro-guide';
import { useAutomaticBackup } from '@/hooks/use-automatic-backup';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { meldeAktivitaet } from '@/lib/aktivitaet';
import { loadErscheinung } from '@/lib/appearance';
import { loadReadingAid } from '@/lib/reading-aid';
import { restorePlaybackAudioMode } from '@/lib/audio-mode';
import { installClipLookup } from '@/lib/clips/lookup';
import { setCatalogUiLanguage } from '@/lib/content/catalog-languages';
import { I18nProvider } from '@/lib/i18n';

// Lehnt ab, wenn der Splash schon versteckt oder bereits jemand anders an
// der Steuerung ist — der Start darf daran nicht als unhandled rejection
// scheitern.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Hoerclips (Phase 11): der Aufloeser aus Phase 3 wird hier einmal
// eingehaengt. Die Screens rufen weiter nur playPronunciation().
installClipLookup();

// Tag/Nacht-Wahl aus den Einstellungen so früh wie möglich übernehmen —
// der native Splash deckt die ersten Bilder ab (23.10.2026).
void loadErscheinung().catch(() => {});
// Lesehilfe (Umschrift/Pinyin/Romaji) aus den Einstellungen übernehmen; Standard ist an.
void loadReadingAid().catch(() => {});

// iOS: Wiedergabe auch bei Stumm-Schalter (Sprachlern-App — sonst wirkt
// jeder Anhören-Knopf kaputt). Siehe lib/audio-mode.ts.
void restorePlaybackAudioMode();

/** Meldet jede Berührung an `lib/aktivitaet` — ohne sie einer Geste wegzunehmen. */
function aktivBeiBeruehrung(): boolean {
  meldeAktivitaet();
  return false;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  // Lernstand täglich auf dem Gerät sichern, ohne Datei und Dialog (08.11.2026).
  useAutomaticBackup();
  // Im Browser zählen auch Mausrad und Tastatur als Benutzung (Akku, 25.10.2026).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const ereignisse = ['wheel', 'keydown', 'pointerdown'] as const;
    for (const art of ereignisse) document.addEventListener(art, meldeAktivitaet, { passive: true });
    return () => {
      for (const art of ereignisse) document.removeEventListener(art, meldeAktivitaet);
    };
  }, []);
  return (
    <View style={styles.wurzel} onStartShouldSetResponderCapture={aktivBeiBeruehrung} onMoveShouldSetResponderCapture={aktivBeiBeruehrung}>
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* auto statt der Systemvorgabe: ohne diese Angabe blieben die
          Statusbar-Icons weiss und waren im Hellmodus unlesbar. */}
      <StatusBar style="auto" />
      {/* App-Sprache (Roadmap v2): Systemsprache erkennen, Einstellung aus
          dem Speicher lesen — für alle Screens und Komponenten darunter. */}
      {/* Katalog je Lernsprache, Schritt 1b: Vor jeder App-Sprache kommen
          ihre Übersetzungen in den geladenen Katalog. */}
      <I18nProvider prepare={setCatalogUiLanguage}>
        {/* Katalog je Lernsprache: Das Tor lädt erst die Lernsprache; bis
            dahin bleibt der native Splash stehen, weil das Overlay ihn erst
            bei seinem ersten Layout ausblendet. */}
        <CatalogGate>
          <AnimatedSplashOverlay />
          <AppTabs />
          {/* Einführung beim ersten Start (24.10.2026), wieder über die Einstellungen. */}
          <IntroGuide />
        </CatalogGate>
      </I18nProvider>
    </ThemeProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  wurzel: { flex: 1 },
});
