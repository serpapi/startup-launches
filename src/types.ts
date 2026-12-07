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
  /** The company's own site, like "acme.ai", once it's known. */
  domain?: string;
  /** The headline the round was read from, when the source has one. */
  title?: string;
  /** Links the source gave with the round, like the AI Mode answer's; one of them may be the company's own site. */
  links?: string[];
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
  /** The company's own site, for funding rounds whose domain is known. */
  domain?: string;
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
  /** New companies to look up the domain of per refresh, one search each. */
  maxDomainLookups?: number;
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
