#!/usr/bin/env node
/**
 * Spiegelt die Content-Binärdateien (Clips, Bilder) nach `public/content/`.
 *
 * WARUM: Der Web-Bundle enthält die Binärdateien nicht (assets.web.ts, der
 * Kaltstart-Fix gegen EMFILE) — auf Web lief `bundledAssetUri` deshalb leer
 * und jede thailändische Aussprache fiel auf die System-Sprachausgabe zurück.
 * Auf typischen Desktops gibt es keine Thai-Stimme, es blieb stumm
 * (Nutzermeldung 2026-09-10). Expo-web serviert `public/` statisch aus; der
 * Web-Zweig in `lib/content/bundled.ts` baut daraus eine URL und LÄDT die
 * Datei erst beim ersten Tipp auf „Anhören" — kein JS-Bundle-Impact, der
 * Kaltstart bleibt schnell.
 *
 * `public/` ist gitignored (204 MB gehört nicht ins Repo); das Skript läuft
 * nach Bedarf lokal und vor jedem `expo export --platform web`.
 *
 * Aufruf: `npm run web:content` (idempotent, spiegelt 1:1 inkl. Löschen
 * von Dateien, die in der Quelle nicht mehr existieren).
 */

const fs = require('fs');
const path = require('path');

function syncWebContent(sourceDir, targetDir) {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Quelle fehlt: ${sourceDir}`);
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const files = fs
    .readdirSync(sourceDir)
    .map((file) => ({ file, stat: fs.statSync(path.join(sourceDir, file)) }))
    .filter((entry) => entry.stat.isFile());
  let copied = 0;
  let skipped = 0;

  for (const { file, stat: fromStat } of files) {
    const from = path.join(sourceDir, file);
    const to = path.join(targetDir, file);
    if (fs.existsSync(to)) {
      const toStat = fs.statSync(to);
      if (toStat.isFile() && toStat.size === fromStat.size) {
        skipped += 1;
        continue;
      }
    }
    const temp = `${to}.tmp`;
    try {
      fs.copyFileSync(from, temp);
      fs.renameSync(temp, to);
      copied += 1;
    } catch (error) {
      try {
        if (fs.existsSync(temp)) fs.unlinkSync(temp);
      } catch {
        // Temp-Cleanup ist best-effort.
      }
      throw error;
    }
  }

  // Gespiegelt heißt 1:1: Dateien, die in der Quelle verschwunden sind (und
  // eventuelle verwaiste .tmp-Dateien), fliegen auch aus dem Ziel.
  const targetFiles = new Set(fs.readdirSync(targetDir));
  let removed = 0;
  for (const file of targetFiles) {
    if (!fs.existsSync(path.join(sourceDir, file))) {
      fs.unlinkSync(path.join(targetDir, file));
      removed += 1;
    }
  }

  return { copied, skipped, removed, total: files.length };
}

if (require.main === module) {
  const source = path.join(__dirname, '..', 'assets', 'content');
  const target = path.join(__dirname, '..', 'public', 'content');
  try {
    const result = syncWebContent(source, target);
    console.log(
      `web:content — ${result.copied} kopiert, ${result.skipped} bereits aktuell, ${result.removed} entfernt (Quelle: ${result.total} Dateien).`
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = { syncWebContent };
