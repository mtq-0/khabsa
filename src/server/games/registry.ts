import type { GameId } from '../../shared/games.ts';
import { createDrawGuessEngine } from './drawGuess.ts';
import { createMostLikelyEngine } from './mostLikely.ts';
import { createOddQuestionEngine } from './oddQuestion.ts';
import { createOutsiderEngine } from './outsider.ts';
import { createOutsiderDrawEngine } from './outsiderDraw.ts';
import { createSpeedQuizEngine } from './speedQuiz.ts';
import { createTabooEngine } from './taboo.ts';
import { createBelieveLieEngine } from './party/believeLie.ts';
import { createCrazyAuctionEngine } from './party/crazyAuction.ts';
import { createCursedWordEngine } from './party/cursedWord.ts';
import { createDrawingChaosEngine } from './party/drawingChaos.ts';
import { createFiveSecondsEngine } from './party/fiveSeconds.ts';
import { createKhabsaCourtEngine } from './party/khabsaCourt.ts';
import { createMakeLaughEngine } from './party/makeLaugh.ts';
import { createSameBrainEngine } from './party/sameBrain.ts';
import { createSecretMissionEngine } from './party/secretMission.ts';
import { createSuspectEngine } from './party/suspect.ts';
import type { GameEngine, ImageAccess } from './types.ts';

export type EngineRegistry = Record<GameId, GameEngine<any>>;

export function createEngines(images: ImageAccess): EngineRegistry {
  return {
    'outsider-word': createOutsiderEngine('word', images),
    'odd-question': createOddQuestionEngine(),
    'outsider-picture': createOutsiderEngine('picture', images),
    'most-likely': createMostLikelyEngine(),
    taboo: createTabooEngine(),
    'speed-quiz': createSpeedQuizEngine(),
    'draw-guess': createDrawGuessEngine(),
    'outsider-draw': createOutsiderDrawEngine(),
    'innocent-suspect': createSuspectEngine(),
    'believe-lie': createBelieveLieEngine(),
    'cursed-word': createCursedWordEngine(),
    'drawing-chaos': createDrawingChaosEngine(),
    'secret-mission': createSecretMissionEngine(),
    'khabsa-court': createKhabsaCourtEngine(),
    'crazy-auction': createCrazyAuctionEngine(),
    'same-brain': createSameBrainEngine(),
    'make-laugh': createMakeLaughEngine(),
    'five-seconds': createFiveSecondsEngine(),
  };
}
