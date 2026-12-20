import { levelLabelKey } from '@/lib/learning-stages';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedButton } from './themed-button';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  hasPronunciationClip,
  isLanguageAvailable,
  playPronunciationWithStatus,
  stopPronunciation,
} from '@/lib/audio';
import { localizedSituation, type ConversationSituation, type ConversationTurn } from '@/lib/conversation/types';
import { useLocale } from '@/lib/i18n';
import { targetLanguageOf, type PairDirection } from '@/lib/languages/types';
import { loadCardStatesForDirection, loadSituations } from '@/lib/repository';
import {
  lesestoffeFuerRichtung,
  tokenisiereFuerAntippen,
  verstaendnisFragen,
  type LeseStoff,
  type TextToken,
  type VerstaendnisFrage,
} from '@/lib/reading-texts';
import { activeVocabularyFor } from '@/data/active-vocabulary';
import { ohneWortabstand, zeigtUmschrift } from '@/lib/languages/definitions';
import { saveReadingAid, useReadingAid } from '@/lib/reading-aid';

/**
 * Längere Hör- und Lesetexte (Schritt 4, Lern-Reiter-Ausbau): Die
 * vorhandenen Situationen als ganze Dialoge — Lesen mit Wörter-Antippen
 * (Bestandswörter zeigen beim Antippen ihre Bedeutung) und zeilenweisem
 * Vorlesen, am Ende Verständnisfragen, die mechanisch aus der Szene
 * abgeleitet sind.
 *
 * FREISCHALTUNG am Wortschatzstand (`lib/reading-texts`): Eine Szene öffnet,
 * wenn ihr eigener Bestands-Wortschatz im Kartenstand der Richtung begonnen
 * ist — gesperrte Szenen nennen ihren Stand, statt still zu fehlen. Kein
 * FSRS-Schreiben: Der Text übt das Lesen und Hören, die Karten laufen in
 * Karteikarte, Diktat und „Sag es auf …“.
 *
 * Einstieg: Liste der Szenen der Richtung (offen oder gesperrt), nach der Wahl die Textansicht.
 * Mit `situationId` (Aufruf aus einem Kapitel) wird diese Szene direkt und ohne Freischaltprüfung geöffnet.
 * `onExit` verlässt die Übung.
 */
export function ReadingTextsRunner({
  direction,
  situationId,
  onExit,
  showBack = true,
}: {
  direction: PairDirection;
  situationId?: string;
  onExit: () => void;
  showBack?: boolean;
}) {
  const { t, uiLanguage } = useLocale();
  const loadKey = `${direction}:${uiLanguage}:${situationId ?? ''}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    stoff: LeseStoff[];
    defaultSituation: ConversationSituation | null;
  } | null>(null);
  const [selected, setSelected] = useState<{ key: string; situation: ConversationSituation | null } | null>(null);
  const stoff = loaded?.key === loadKey ? loaded.stoff : null;
  const gewaehlt = selected?.key === loadKey
    ? selected.situation
    : loaded?.key === loadKey
      ? loaded.defaultSituation
      : null;

  // Szenen und Kartenstand der Richtung laden und daraus Freischaltung und Fortschritt je Szene berechnen.
  // `cancelled` verwirft veraltete Ergebnisse; beim Verlassen verstummt das Vorlesen.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [situationen, cards] = await Promise.all([
          loadSituations(),
          loadCardStatesForDirection(direction),
        ]);
        if (cancelled) return;
        // Feste Szene aus einem Kapitel: nur sie berechnen, immer offen, unabhängig vom Wortschatzstand.
        const all = lesestoffeFuerRichtung({
          direction,
          situationen: (situationId ? situationen.filter((s) => s.id === situationId) : situationen)
            .map((s) => localizedSituation(s, uiLanguage)),
          pool: activeVocabularyFor(targetLanguageOf(direction)),
          cards,
          latin: !ohneWortabstand(targetLanguageOf(direction)),
        });
        const nextStoff = situationId ? all.map((entry) => ({ ...entry, offen: true })) : all;
        setLoaded({
          key: loadKey,
          stoff: nextStoff,
          defaultSituation: situationId && nextStoff[0] ? nextStoff[0].situation : null,
        });
      } catch {
        if (!cancelled) setLoaded({ key: loadKey, stoff: [], defaultSituation: null });
      }
    })();
    return () => {
      cancelled = true;
      void stopPronunciation();
    };
  }, [direction, uiLanguage, situationId, loadKey]);

  if (stoff === null) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.assembling')}
      </ThemedText>
    );
  }

  // Szene gewählt: „Zurück“ führt zur Liste, bei fester Szene (Kapitel) ganz hinaus.
  if (gewaehlt) {
    return (
      <TextAnsicht
        situation={gewaehlt}
        backLabel={
          situationId
            ? (showBack ? t('common.back') : null)
            : t('roleplay.otherScene')
        }
        onExit={() => {
          void stopPronunciation();
          if (situationId) onExit();
          else setSelected({ key: loadKey, situation: null });
        }}
        onBeenden={onExit}
      />
    );
  }

  if (stoff.length === 0) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('mode.lesestoffe')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('conversation.noneForDirection')}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  // Szenenliste: Gesperrte Szenen bleiben sichtbar und nennen ihren Stand
  // (begonnene von nötigen Wörtern).
  return (
    <>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('texts.pick')}
        </ThemedText>
        {showBack ? (
          <Pressable
            onPress={onExit}
            accessibilityRole="button"
            accessibilityLabel={t('drill.exit')}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('drill.exit')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.szeneListe}>
        {stoff.map((eintrag) => (
          <Pressable
            key={eintrag.situation.id}
            disabled={!eintrag.offen}
            onPress={() => setSelected({ key: loadKey, situation: eintrag.situation })}
            accessibilityRole="button"
            accessibilityLabel={t('dashboard.cta', { direction: eintrag.situation.title })}
            style={({ pressed }) => [pressed && eintrag.offen && styles.pressed]}>
            <ThemedView
              type={eintrag.offen ? 'backgroundElement' : 'backgroundSelected'}
              style={styles.szeneZeile}>
              <ThemedText
                type="smallBold"
                style={eintrag.offen ? undefined : { opacity: 0.6 }}>
                {eintrag.situation.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {eintrag.offen
                  ? `${t(levelLabelKey(eintrag.situation.level))} · ${t('texts.knownOf', {
                      known: eintrag.bekannt,
                      total: eintrag.poolWoerter,
                    })}`
                  : t('texts.lockedBody', {
                      known: eintrag.gesamtBegonnen,
                      needed: eintrag.schwellwert,
                    })}
              </ThemedText>
            </ThemedView>
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** Eine geöffnete Szene: Zeilen mit Antipp-Wörtern, Vorlesen, Fragen. */
function TextAnsicht({
  situation,
  backLabel,
  onExit,
  onBeenden,
}: {
  situation: ConversationSituation;
  backLabel?: string | null;
  onExit: () => void;
  onBeenden: () => void;
}) {
  const { t, uiLanguage } = useLocale();
  const colors = useTheme();
  const sprache = targetLanguageOf(situation.direction);
  const readingAidVisible = useReadingAid();
  const hasReadingAid = zeigtUmschrift(sprache);
  const showRoman = hasReadingAid && readingAidVisible;
  // Nur der Wortschatz der Lernsprache (sonst trifft ein deutscher Text auf
  // englische Einträge), Bedeutung in der App-Sprache wie die Zeilen selbst.
  const zeilenTokens = useMemo(() => {
    const pool = activeVocabularyFor(sprache);
    return situation.scriptTurns.map((zeile) =>
      tokenisiereFuerAntippen(zeile.thai, pool, !ohneWortabstand(sprache), uiLanguage, sprache)
    );
  }, [situation, sprache, uiLanguage]);
  // `woerter`: zuletzt angetippte Wörter (höchstens 3, neuestes vorn) für die Bedeutungsleiste unter der Zeile;
  // `uebersetzt`: Zeilenindizes mit aufgedeckter Übersetzung; `fragenStufe`: null = Lesen, Zahl = Index der Frage
  // (hinter der letzten Frage folgt der Abschluss).
  const [woerter, setWoerter] = useState<{ text: string; roman: string; german: string }[]>([]);
  const [uebersetzt, setUebersetzt] = useState<Set<number>>(new Set());
  const [fragenStufe, setFragenStufe] = useState<number | null>(null);

  // Fester Seed aus dem Titel: dieselbe Szene ergibt bei jedem Öffnen dieselben Fragen.
  const fragen = useMemo(() => verstaendnisFragen(situation, situation.title.length + 5), [situation]);

  // Zeile vorlesen; ohne Clip und ohne Systemstimme bleibt es stumm, das Lesen funktioniert trotzdem.
  const spiele = useCallback((zeile: ConversationTurn) => {
    void (async () => {
      try {
        const request = { text: zeile.thai, language: sprache, purpose: 'sentence' as const };
        if (!await hasPronunciationClip(request) && await isLanguageAvailable(sprache) === false) return;
        await playPronunciationWithStatus(request);
      } catch {
        // Ohne Ton bleibt der Text — Lesen funktioniert unabhängig.
      }
    })();
  }, [sprache]);

  // Nur Wörter aus dem Bestand (`token.entry`) sind antippbar; ein erneutes Antippen rückt das Wort wieder nach vorn.
  const antippen = (token: TextToken) => {
    if (!token.entry) return;
    setWoerter((liste) => {
      const ohne = liste.filter((w) => w.text !== token.text);
      return [{ text: token.text, roman: token.entry!.roman, german: token.entry!.german }, ...ohne].slice(0, 3);
    });
  };

  // Übersetzung einer Zeile ein- bzw. ausblenden (Umschalter je Zeilenindex).
  const zeileUebersetzen = (i: number) => {
    setUebersetzt((alt) => {
      const neu = new Set(alt);
      if (neu.has(i)) neu.delete(i);
      else neu.add(i);
      return neu;
    });
  };

  // Fragen-Phase?
  if (fragenStufe !== null) {
    const frage = fragen[fragenStufe];
    if (!frage) {
      return (
        <>
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold">{t('texts.done')}</ThemedText>
            <View style={styles.actions}>
              <ThemedButton label={t('roleplay.otherScene')} onPress={onExit} />
              <ThemedButton label={t('common.back')} onPress={onBeenden} />
            </View>
          </ThemedView>
        </>
      );
    }
    return (
      <FrageAnsicht
        key={frage.id}
        hasReadingAid={hasReadingAid}
        readingAidVisible={readingAidVisible}
        showRoman={showRoman}
        turns={situation.scriptTurns}
        frage={frage}
        weiter={() => setFragenStufe((v) => (v ?? 0) + 1)}
      />
    );
  }

  return (
    <>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {situation.title}
        </ThemedText>
        {backLabel !== null ? (
          <Pressable
            onPress={onExit}
            accessibilityRole="button"
            accessibilityLabel={backLabel ?? t('common.back')}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              {backLabel ?? t('common.back')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {situation.setting}
      </ThemedText>
      {hasReadingAid ? (
        <View style={styles.actions}>
          <Pressable
            onPress={() => void saveReadingAid(!readingAidVisible).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel={t(readingAidVisible ? 'readingAid.hide' : 'readingAid.show')}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" style={{ color: colors.accent }}>
              {t(readingAidVisible ? 'readingAid.hide' : 'readingAid.show')}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      {situation.scriptTurns.map((zeile, i) => {
        const tokens = zeilenTokens[i];
        return (
          <ThemedView
            key={`${i}`}
            type={zeile.speaker === 'learner' ? 'backgroundSelected' : 'backgroundElement'}
            style={styles.zeile}>
            <View style={styles.zeileKopf}>
              <ThemedText type="small" themeColor="textSecondary">
                {zeile.speaker === 'learner' ? t('conversation.you') : t('conversation.partner')}
              </ThemedText>
              <Pressable
                onPress={() => spiele(zeile)}
                accessibilityRole="button"
                accessibilityLabel={t('conversation.listenA11y', { text: zeile.thai })}
                style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
                <ThemedText type="small" style={{ color: colors.accent }}>
                  {t('drill.playAgain')}
                </ThemedText>
              </Pressable>
            </View>
            {/* Der Text: tippbare Bestandswörter hervorgehoben. */}
            <View style={styles.textZeile}>
              {tokens.map((token, j) =>
                token.entry ? (
                  <Pressable
                    key={`${j}`}
                    onPress={() => antippen(token)}
                    accessibilityRole="button"
                    accessibilityLabel={`${token.text}: ${token.entry.german}`}
                    style={({ pressed }) => [pressed && styles.pressed]}>
                    <ThemedText
                      type="default"
                      style={[styles.tippbar, { color: colors.accent, borderColor: colors.accent }]}>
                      {token.text}
                    </ThemedText>
                  </Pressable>
                ) : (
                  <ThemedText key={`${j}`} type="default">
                    {token.text}
                  </ThemedText>
                )
              )}
            </View>
            {showRoman && zeile.roman ? <ThemedText type="small" themeColor="textSecondary">
              {zeile.roman}
            </ThemedText> : null}

            {woerter.filter((w) => zeile.thai.includes(w.text)).length > 0 ? (
              <View style={styles.wortKasten}>
                {woerter
                  .filter((w) => zeile.thai.includes(w.text))
                  .map((w) => (
                    <ThemedText key={w.text} type="small">
                      {w.text}{showRoman && w.roman ? ` · ${w.roman}` : ''} — {w.german}
                    </ThemedText>
                  ))}
              </View>
            ) : null}

            {uebersetzt.has(i) ? (
              <ThemedText type="small" themeColor="textSecondary">
                {zeile.german}
              </ThemedText>
            ) : (
              <Pressable
                onPress={() => zeileUebersetzen(i)}
                accessibilityRole="button"
                accessibilityLabel={t('texts.showTranslation')}
                style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('texts.showTranslation')}
                </ThemedText>
              </Pressable>
            )}
          </ThemedView>
        );
      })}

      {situation.corrections.map((hint, index) => <ThemedView key={index} type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{hint.issue}</ThemedText>
        <ThemedText type="small">{hint.explanation}</ThemedText>
      </ThemedView>)}
      {fragen.length > 0 ? (
        <ThemedButton
          label={t('texts.questionsTitle')}
          onPress={() => {
            void stopPronunciation();
            setFragenStufe(0);
          }}
          variant="primary"
        />
      ) : null}
    </>
  );
}

/**
 * Eine Verständnisfrage (Bedeutung oder „Wer sagt …?“). Die erste Antwort sperrt die Auswahl, zeigt Richtig/Falsch
 * samt Übersetzung/Belegstelle und hebt die richtige Option hervor; erst dann erscheint „Weiter“.
 * Nichts wird bewertet oder gespeichert. `showRoman` blendet die Lesehilfe (Thai/Chinesisch/Japanisch) ein.
 */
function FrageAnsicht({
  frage,
  weiter,
  turns,
  hasReadingAid,
  readingAidVisible,
  showRoman,
}: {
  frage: VerstaendnisFrage;
  weiter: () => void;
  turns: ConversationTurn[];
  hasReadingAid: boolean;
  readingAidVisible: boolean;
  showRoman: boolean;
}) {
  const { t } = useLocale();
  const colors = useTheme();
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);

  // Sprecherfragen haben feste Optionen (Du/Gegenüber), Bedeutungsfragen bringen ihre Zeilen als Optionen mit.
  const optionenMitLabels: { label: string }[] =
    frage.art === 'sprecher'
      ? [{ label: t('conversation.you') }, { label: t('conversation.partner') }]
      : frage.optionen.map((label) => ({ label }));

  // Belegstelle und Übersetzung für die Auswertung nach der Antwort.
  const richtigText = frage.art === 'sprecher' ? frage.frage : (frage.optionen[frage.correctIndex] ?? '');
  const belegIndex = turns.findIndex((turn) => turn.thai === richtigText);
  const belegTurn = belegIndex >= 0 ? turns[belegIndex] : undefined;
  const falschText = frage.art === 'bedeutung' && gewaehlt !== null && gewaehlt !== frage.correctIndex
    ? frage.optionen[gewaehlt]
    : undefined;
  const falschTurn = falschText ? turns.find((turn) => turn.thai === falschText) : undefined;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <ThemedText type="smallBold">
          {frage.art === 'bedeutung' ? t('texts.questionMeaning') : t('texts.questionSpeaker')}
        </ThemedText>
        {hasReadingAid ? (
          <Pressable
            onPress={() => void saveReadingAid(!readingAidVisible).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel={t(readingAidVisible ? 'readingAid.hide' : 'readingAid.show')}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" style={{ color: colors.accent }}>
              {t(readingAidVisible ? 'readingAid.hide' : 'readingAid.show')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <ThemedText type="subtitle" maxFontSizeMultiplier={2}>
        {frage.frage}
      </ThemedText>
      {showRoman && frage.frageRoman && frage.frageRoman !== frage.frage ? (
        <ThemedText type="small" themeColor="textSecondary">{frage.frageRoman}</ThemedText>
      ) : null}
      <View style={styles.options}>
        {optionenMitLabels.map((option, i) => (
          <Pressable
            key={`${option.label}:${i}`}
            onPress={() => {
              if (gewaehlt !== null) return;
              setGewaehlt(i);
            }}
            disabled={gewaehlt !== null}
            accessibilityRole="button"
            style={({ pressed }) => [pressed && styles.pressed]}>
            <ThemedView
              type={
                gewaehlt === null
                  ? 'backgroundSelected'
                  : i === frage.correctIndex
                    ? 'accent'
                    : 'backgroundSelected'
              }
              style={styles.optionButton}>
              <ThemedText
                type="small"
                themeColor={gewaehlt !== null && i === frage.correctIndex ? 'accentText' : 'text'}
                numberOfLines={2}>
                {option.label}
              </ThemedText>
              {showRoman && frage.optionenRoman?.[i] && frage.optionenRoman[i] !== option.label ? (
                <ThemedText
                  type="small"
                  themeColor={gewaehlt !== null && i === frage.correctIndex ? 'accentText' : 'textSecondary'}>
                  {frage.optionenRoman[i]}
                </ThemedText>
              ) : null}
            </ThemedView>
          </Pressable>
        ))}
      </View>
      {gewaehlt !== null ? (
        <>
          <ThemedText type="smallBold">
            {gewaehlt === frage.correctIndex ? t('sentence.correct') : t('drill.wrong')}
          </ThemedText>
          {belegTurn ? (
            <ThemedView type="backgroundSelected" style={styles.evidenceBox}>
              <ThemedText type="small">
                {`#${belegIndex + 1} · ${richtigText}`}
              </ThemedText>
              {showRoman && belegTurn.roman && belegTurn.roman !== richtigText ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {belegTurn.roman}
                </ThemedText>
              ) : null}
              {belegTurn.german ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {belegTurn.german}
                </ThemedText>
              ) : null}
              {falschTurn && falschTurn.german ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`${falschText} — ${falschTurn.german}`}
                </ThemedText>
              ) : null}
            </ThemedView>
          ) : null}
          <ThemedButton label={t('common.next')} onPress={weiter} />
        </>
      ) : null}
    </ThemedView>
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
  szeneListe: {
    gap: Spacing.two,
  },
  szeneZeile: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
    minHeight: 44,
    justifyContent: 'center',
  },
  zeile: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  zeileKopf: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textZeile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: Spacing.one,
  },
  tippbar: {
    textDecorationLine: 'underline',
    borderWidth: 0,
    borderBottomWidth: 1,
  },
  wortKasten: {
    gap: Spacing.one,
    opacity: 0.9,
  },
  evidenceBox: {
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: 2,
  },
  options: {
    gap: Spacing.two,
  },
  optionButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});
