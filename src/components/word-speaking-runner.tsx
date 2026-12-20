import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  hasPronunciationClip,
  isLanguageAvailable,
  playPronunciationWithStatus,
  stopPronunciation,
} from '@/lib/audio';
import { ThemedButton } from './themed-button';
import { ThemedText, displayLineHeight } from './themed-text';
import { ThemedView } from './themed-view';
import { TranslationKey, useLocale } from '@/lib/i18n';
import { targetLanguageOf, type PairDirection } from '@/lib/languages/types';
import type { LearningStage } from '@/lib/learning-stages';
import {
  buildWordSpeakingSession,
  type WordSpeakingTask,
} from '@/lib/speaking/word-session';

/**
 * Wort-Nachsprechen für Englisch und Spanisch (Lern-Reiter-Ausbau 13.09.).
 *
 * Der Ablauf je Wort: Musterlösung anhören (Clip vor Systemstimme, wie
 * überall) → laut nachsprechen → weiter. Es gibt bewusst KEINE Bewertung:
 * Eine Aussprachemessung wie bei Thai (AE-48) existiert für diese Sprachen
 * nicht, und der Hinweis „nicht bewertet" steht deshalb von Anfang an da —
 * dieselbe Ehrlichkeit wie in den Satzübungen.
 *
 * Der Runner hängt nur an `{ direction, onExit }` — Stoff und Runde zieht er
 * sich selbst (`lib/speaking/word-session`), wie Diktat- und Satz-Runner.
 */
export function WordSpeakingRunner({
  direction,
  stage,
  onExit,
}: {
  direction: PairDirection;
  /** Wörter nur aus dieser Stufe. */
  stage?: LearningStage;
  onExit: () => void;
}) {
  const { t, languageName } = useLocale();
  const colors = useTheme();
  const language = targetLanguageOf(direction);

  // `tasks` = null: Runde wird geladen; `empty`: Es gibt in dieser Stufe keine Wörter; `notice`: Hinweis zur
  // Wiedergabe (keine Stimme / Fehler), erscheint unter dem Wort.
  const [round, setRound] = useState(0);
  const loadKey = `${direction}:${stage ?? ''}:${round}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    tasks: WordSpeakingTask[] | null;
    empty: boolean;
    error: string | null;
  } | null>(null);
  const [cursor, setCursor] = useState<{ key: string; index: number; notice: TranslationKey | null }>({
    key: loadKey,
    index: 0,
    notice: null,
  });
  // Laufnummer: Jeder Neustart und jedes Verlassen erhöht sie, damit späte Antworten (Laden, Wiedergabe)
  // einer alten Runde nichts mehr in den State schreiben.
  const generation = useRef(0);

  const isLoaded = loaded?.key === loadKey;
  const tasks = isLoaded ? loaded.tasks : null;
  const empty = isLoaded ? loaded.empty : false;
  const loadError = isLoaded ? loaded.error : null;
  const index = cursor.key === loadKey ? cursor.index : 0;
  const notice = cursor.key === loadKey ? cursor.notice : null;

  // Neue Runde laden (Start, „Neue Runde“, „Erneut versuchen“).
  const restart = useCallback(() => {
    setRound((value) => value + 1);
  }, []);

  // Beim Einhängen und bei Richtungs-/Stufen-/Rundenwechsel laden; beim Verlassen Laufnummer erhöhen und Ton stoppen.
  useEffect(() => {
    const turn = ++generation.current;
    buildWordSpeakingSession({ direction, stage })
      .then((session) => {
        if (generation.current !== turn) return;
        if (session.tasks.length === 0) setLoaded({ key: loadKey, tasks: null, empty: true, error: null });
        else setLoaded({ key: loadKey, tasks: session.tasks, empty: false, error: null });
      })
      .catch((e) => {
        if (generation.current !== turn) return;
        setLoaded({ key: loadKey, tasks: null, empty: false, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      generation.current += 1;
      void stopPronunciation();
    };
  }, [direction, stage, loadKey]);

  // Die Musterlösung spielt beim Erscheinen des Worts automatisch — wie in
  // den Auswahlübungen. Wer sie noch einmal hören will, nutzt den Knopf.
  useEffect(() => {
    const task = tasks?.[index];
    if (!task) return;
    const turn = generation.current;
    void (async () => {
      try {
        const request = { text: task.term, language, purpose: 'vocabulary' as const };
        if (!await hasPronunciationClip(request) && await isLanguageAvailable(language) === false) {
          if (generation.current === turn) setCursor((prev) => ({ key: loadKey, index: prev.key === loadKey ? prev.index : 0, notice: 'speaking.noticeNone' }));
          return;
        }
        const playback = await playPronunciationWithStatus(request);
        if (generation.current !== turn) return;
        setCursor((prev) => ({
          key: loadKey,
          index: prev.key === loadKey ? prev.index : 0,
          notice: playback.kind === 'unavailable' ? 'speaking.noticeNone' : null,
        }));
      } catch {
        if (generation.current === turn) setCursor((prev) => ({ key: loadKey, index: prev.key === loadKey ? prev.index : 0, notice: 'speaking.noticeError' }));
      }
    })();
  }, [tasks, index, language, loadKey]);

  if (loadError) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('speaking.loadFailedTitle')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.assembleFailed', { message: loadError })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.retry')} onPress={restart} />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  if (!tasks) {
    return empty ? (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('wordSpeaking.noneFor')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('wordSpeaking.note')}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    ) : (
      <ThemedText type="small" themeColor="textSecondary">
        {t('speaking.assembling')}
      </ThemedText>
    );
  }

  const task = tasks[index];

  // Hinter dem letzten Wort: Abschluss ohne Punktzahl (es gibt keine Aussprachemessung für diese Sprachen).
  if (!task) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">
          {t('wordSpeaking.summary', { count: tasks.length })}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('wordSpeaking.noScore')}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('drill.newRound')} onPress={restart} />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  return (
    <>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('wordSpeaking.progress', { index: index + 1, total: tasks.length })}
        </ThemedText>
        <Pressable
          onPress={() => {
            // Laufende Wiedergabe-Antworten entwerten, dann Ton stoppen und gehen.
            generation.current += 1;
            void stopPronunciation();
            onExit();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('speaking.exitA11y')}
          style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('drill.exit')}
          </ThemedText>
        </Pressable>
      </View>

      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('wordSpeaking.prompt', { language: languageName(language) })}
        </ThemedText>
        {/* Das Wort in Displaygröße — derselbe Skalierungsdeckel wie in den
            Satzübungen, damit lange Wörter nicht aus dem Screen laufen. */}
        <ThemedText type="subtitle" maxFontSizeMultiplier={2} style={{ lineHeight: displayLineHeight(32, 2) }}>
          {task.term}
        </ThemedText>
        {/* Lateinische Wörter ohne eigene Umschrift („dar“) nicht doppelt. */}
        {task.roman && task.roman !== task.term ? (
          <ThemedText type="small" themeColor="textSecondary">
            {task.roman}
          </ThemedText>
        ) : null}
        <ThemedText type="small">{task.meaning}</ThemedText>

        {notice ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t(notice)}
          </ThemedText>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('drill.playAgainA11y')}
            onPress={() => {
              const turn = generation.current;
              void (async () => {
                try {
                  await playPronunciationWithStatus({
                    text: task.term,
                    language,
                    purpose: 'vocabulary',
                  });
                } catch {
                  if (generation.current === turn) {
                    setCursor((prev) => ({ key: loadKey, index: prev.key === loadKey ? prev.index : 0, notice: 'speaking.noticeError' }));
                  }
                }
              })();
            }}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" style={{ color: colors.accent }}>
              {t('drill.playAgain')}
            </ThemedText>
          </Pressable>
        </View>
      </ThemedView>

      <ThemedText type="small" themeColor="textSecondary">
        {t('wordSpeaking.note')}
      </ThemedText>

      <ThemedButton
        label={t('speaking.nextWord')}
        onPress={() => setCursor((prev) => ({ key: loadKey, index: (prev.key === loadKey ? prev.index : 0) + 1, notice: null }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tapTarget: {
    minHeight: 44,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
