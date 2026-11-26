export type Kind = "raised" | "launched" | "fun";

export interface Source {
  name: string;
  url: string;
  site: string;
}

export interface Round {
  company: string;
  stage: string;
  /** Already short, like "$3.5M". */
  amount: string;
  purpose: string;
  description: string;
  url: string;
  source: string;
  image: string;
  publishedAt: string | null;
}

export interface Launch {
  name: string;
  pitch: string;
  url: string;
  previewUrl: string;
  source: Source;
  meta: string;
  points: number;
}

export interface Startup {
  kind: Kind;
  name: string;
  description: string;
  summary: string;
  image: string;
  amount: string;
  stage: string;
  url: string;
  previewUrl: string;
  source: Source;
  meta: string;
  publishedAt: string | null;
  rank: number;
}

export interface Topic {
  focus: string;
  newsQuery: string;
  keywords: string[];
  days: number;
}

export interface Config extends Topic {
  minPoints: number;
  maxLaunches: number;
  maxRounds: number;
}

export interface Digest {
  topic: string;
  updatedAt: string;
  focus: string;
  days: number;
  /** Whether a SerpApi key was set. */
  withKey: boolean;
  notes: string[];
  failed: string[];
  startups: Startup[];
}
