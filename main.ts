import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const SCORER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageArtifacts(): void {
  const gameSource = join(repoDir, 'game');
  const shotsSource = join(repoDir, 'screenshots');

  mkdirSync(targetDir, { recursive: true });
  cpSync(gameSource, join(targetDir, 'game'), { recursive: true });

  const shotsDest = join(targetDir, 'screenshots');
  mkdirSync(shotsDest, { recursive: true });
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, shotsDest, { recursive: true });
  }

  try {
    const dossierPayload = buildDossier(targetDir, SCORER_CAPS);
    writeFileSync(join(targetDir, 'dossier.json'), dossierPayload);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Dossier build failed [${err.limit ?? 'rule'}]: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

stageArtifacts();
