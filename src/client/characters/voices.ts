/**
 * The voice of every KHABSA character: a cartoon "throat" each one has for itself, used for its emote vocalizations
 * (laughs, gasps, cheers, grunts, cries... never words). The sounds are synthesised in the browser from these settings
 * (src/client/fx/vocal.ts), so there are no recordings to license and nothing to download.
 *
 * What makes two characters sound different:
 *   pitch   the voice's base pitch (Hz): a deep old man ~90, a man ~120, a woman ~220, a kid ~300, the cat ~420
 *   tract   the size of the "throat" (formant scale): bigger tract = darker, rounder voice (the camel 0.78), smaller = brighter
 *   breath  how airy the voice is (0..1);  rasp  gravel / vocal fry (0..1);  shake  an old voice's tremble (0..1)
 *   tempo   how fast it talks (1 = normal);  range  how much the pitch moves (how expressive)
 *   laugh   its own laugh: the vowel ("ha", "hee", "ho", "heh", "hu", the throaty "kh"), how many beats
 *   quirk   a signature noise: a snort after laughing, a whistle, the cat's meow, the camel's grunt, a yawn,
 *           sobs, a squeal, the zaghrouta (ululation) of the women at weddings, a beep-beep for the geeky ones...
 * Index order = AVATAR_CHARACTERS (src/shared/avatars.ts); the array length is checked by the tests.
 */
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
export type Quirk = 'none' | 'snort' | 'whistle' | 'meow' | 'grunt' | 'yawn' | 'sob' | 'squeal' | 'zaghrouta' | 'beep' | 'cough' | 'tongue';

export interface VoiceProfile {
  /** a short description for the character check page */
  style: string;
  pitch: number;
  tract: number;
  breath: number;
  rasp: number;
  shake: number;
  tempo: number;
  range: number;
  laugh: { vowel: Vowel | 'kh'; beats: number };
  quirk: Quirk;
  /** loudness trim so every voice sits at the same level (measured: e2e/character-voices.spec.ts) */
  level: number;
}

const v = (style: string, pitch: number, tract: number, breath: number, rasp: number, shake: number, tempo: number, range: number, laugh: Vowel | 'kh', beats: number, quirk: Quirk): VoiceProfile => ({
  style,
  pitch,
  tract,
  breath,
  rasp,
  shake,
  tempo,
  range,
  laugh: { vowel: laugh, beats },
  quirk,
  level: 1,
});

export const CHARACTER_VOICES: readonly VoiceProfile[] = [
  /* 0  أبو العبد */ v('زلمة كبير، صوت عريض وضحكة "هوهو"', 112, 0.96, 0.18, 0.35, 0.05, 0.9, 1.0, 'o', 4, 'cough'),
  /* 1  أم العبد */ v('أم حنونة، ضحكة "هيهي" وزغرودة بالفرح', 228, 1.16, 0.22, 0.08, 0.04, 1.05, 1.2, 'e', 5, 'zaghrouta'),
  /* 2  الحجّي أبو صالح */ v('حجّي كبير، صوت مرجوف وبطيء', 96, 0.93, 0.3, 0.3, 0.35, 0.75, 0.8, 'o', 3, 'cough'),
  /* 3  أبو شنب سوّاق التكسي */ v('سوّاق زهقان، صوت خشن مع شخرة', 118, 0.95, 0.15, 0.55, 0.02, 1.0, 1.1, 'a', 4, 'snort'),
  /* 4  بيّاع الفلافل */ v('بيّاع مرح، عالي وسريع', 135, 1.0, 0.12, 0.2, 0.03, 1.2, 1.35, 'a', 6, 'whistle'),
  /* 5  القهوجي */ v('قهوجي رايق، هادي ومبحوح', 124, 0.98, 0.35, 0.25, 0.04, 0.85, 0.9, 'e', 3, 'none'),
  /* 6  الشب الكول */ v('شب كول، ضحكة قصيرة "هه" وصفرة', 130, 1.02, 0.25, 0.1, 0.0, 0.95, 0.8, 'e', 2, 'whistle'),
  /* 7  البنت المهضومة */ v('بنت مهضومة، ضحكة "هيهيهي" عالية وصريخ', 252, 1.2, 0.18, 0.05, 0.03, 1.2, 1.5, 'i', 6, 'squeal'),
  /* 8  الولد الشقي */ v('ولد شقي، صوت رفيع وسريع وطلعة لسان', 305, 1.32, 0.12, 0.05, 0.02, 1.35, 1.45, 'i', 7, 'tongue'),
  /* 9  تيتا */ v('تيتا، صوت حنون مرجوف وزغرودة', 212, 1.12, 0.35, 0.12, 0.4, 0.8, 1.0, 'e', 4, 'zaghrouta'),
  /* 10 البدوي */ v('بدوي، صوت عميق وضحكة من الحلق "خخخ"', 102, 0.9, 0.22, 0.45, 0.03, 0.85, 1.0, 'kh', 4, 'grunt'),
  /* 11 طالب التوجيهي */ v('طالب مضغوط، صوت عادي متوتر وتنهيدات', 140, 1.04, 0.28, 0.08, 0.12, 1.15, 1.2, 'a', 4, 'sob'),
  /* 12 الأستاذ */ v('أستاذ، صوت مرتّب ونحنحة', 122, 0.99, 0.15, 0.15, 0.02, 0.9, 0.85, 'e', 3, 'cough'),
  /* 13 لاعب النشامى */ v('لاعب، صوت قوي وهتاف', 128, 0.98, 0.15, 0.3, 0.0, 1.1, 1.4, 'a', 4, 'whistle'),
  /* 14 الشيف أبو المناسف */ v('شيف، صوت عريض وضحكة "هوهوهو"', 106, 0.92, 0.18, 0.3, 0.03, 0.9, 1.1, 'o', 5, 'snort'),
  /* 15 اليوتيوبر */ v('يوتيوبر، صوت عالي ومبالغ', 150, 1.06, 0.12, 0.05, 0.0, 1.3, 1.6, 'a', 5, 'squeal'),
  /* 16 أم العروس */ v('أم العروس، فرحانة وزغرودة طويلة', 238, 1.15, 0.15, 0.1, 0.06, 1.1, 1.4, 'a', 5, 'zaghrouta'),
  /* 17 العريس */ v('عريس متوتر، ضحكة عصبية', 134, 1.02, 0.22, 0.08, 0.15, 1.15, 1.2, 'e', 5, 'none'),
  /* 18 أبو نومة */ v('نعسان دايماً، بطيء مع تثاؤب', 110, 0.95, 0.4, 0.3, 0.05, 0.65, 0.7, 'u', 3, 'yawn'),
  /* 19 أبو زعل */ v('زعلان، صوت مكسور وشهقات', 126, 1.0, 0.3, 0.15, 0.2, 0.85, 1.1, 'u', 3, 'sob'),
  /* 20 المبرمج */ v('مبرمج، صوت خفيف ونغمة "بيب"', 138, 1.03, 0.2, 0.05, 0.0, 1.1, 0.75, 'e', 3, 'beep'),
  /* 21 الدكتورة */ v('دكتورة، صوت ناعم وواثق', 218, 1.14, 0.18, 0.05, 0.0, 1.0, 1.0, 'e', 4, 'none'),
  /* 22 الحكم */ v('حكم، صوت حاد وصفّارة', 132, 1.0, 0.12, 0.25, 0.0, 1.1, 1.15, 'a', 3, 'whistle'),
  /* 23 خالتو الحشرية */ v('خالتو الحشرية، "إييه!" عالية وضحكة "هيه"', 244, 1.18, 0.15, 0.1, 0.05, 1.25, 1.5, 'i', 5, 'squeal'),
  /* 24 المهندس */ v('مهندس، صوت جدّي ونحنحة', 120, 0.98, 0.15, 0.2, 0.0, 0.95, 0.9, 'a', 3, 'cough'),
  /* 25 الدبّيك */ v('دبّيك، حماسي وهتاف "هيييه"', 125, 0.97, 0.15, 0.35, 0.0, 1.2, 1.45, 'e', 5, 'whistle'),
  /* 26 سيدو */ v('سيدو، صوت مرجوف كبير وضحكة "هيهيه" وكحّة', 92, 0.94, 0.35, 0.35, 0.45, 0.7, 0.9, 'e', 4, 'cough'),
  /* 27 أبو الشاورما */ v('أبو الشاورما، صوت مبسوط عريض', 115, 0.95, 0.15, 0.3, 0.02, 1.05, 1.2, 'o', 5, 'snort'),
  /* 28 الفنّانة */ v('فنّانة، صوت حالم وطويل', 232, 1.17, 0.3, 0.02, 0.08, 0.85, 1.35, 'a', 4, 'none'),
  /* 29 الكابتن الطيّار */ v('كابتن، صوت واثق ونظيف', 116, 0.96, 0.1, 0.1, 0.0, 0.95, 0.9, 'a', 3, 'beep'),
  /* 30 الجمل أبو سنام */ v('جمل! غرغرة وصوت عميق كثير', 74, 0.78, 0.3, 0.75, 0.05, 0.7, 0.9, 'kh', 3, 'grunt'),
  /* 31 بسبس قطّة الحارة */ v('قطّة! مواء عالي', 430, 1.45, 0.2, 0.05, 0.05, 1.1, 1.3, 'i', 3, 'meow'),
];

/**
 * Average loudness of each voice over its 12 reactions, measured by rendering them in Chromium (OfflineAudioContext,
 * RMS). High voices land more of their buzz inside the mouth's resonances and come out louder; the trim evens that out.
 */
const MEASURED_RMS = [0.0599, 0.0843, 0.0571, 0.0596, 0.0839, 0.0681, 0.0891, 0.0968, 0.1048, 0.0887, 0.0489, 0.0663, 0.0678, 0.0822, 0.0637, 0.0667, 0.0844, 0.0691, 0.0652, 0.0696, 0.0752, 0.0829, 0.0846, 0.0933, 0.0651, 0.0815, 0.0559, 0.0631, 0.0989, 0.0745, 0.043, 0.0832];
const TARGET_RMS = 0.075;
CHARACTER_VOICES.forEach((voice, i) => ((voice as { level: number }).level = +(TARGET_RMS / (MEASURED_RMS[i] ?? TARGET_RMS)).toFixed(3)));

export function voiceOf(characterIndex: number): VoiceProfile {
  return CHARACTER_VOICES[characterIndex] ?? CHARACTER_VOICES[0];
}
