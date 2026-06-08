export interface VocabWord {
  day: string;
  word: string;
  meaning: string;
  pron?: string;
  pos?: string;
  ex_en?: string;
  ex_ko?: string;
}

export interface VocabSheet {
  sheet: string;
  count: number;
  words: VocabWord[];
}

export type VocabBank = VocabSheet[];
