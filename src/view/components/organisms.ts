import { html } from "../../lib/html.ts";
import { CardFooter, CardTitle, JumpLink, Picture, RefreshControl, SectionHeading, StepItem } from "./molecules.ts";
import { longDate } from "../format.ts";
import type { Html } from "../../lib/html.ts";
import type { Step } from "./molecules.ts";
import type { Kind, Startup } from "../../types.ts";

export interface Section {
  id: Kind;
  title: string;
  label: string;
  note: string;
  visible: number;
  featureFirst: boolean;
  startups: Startup[];
}

const StartupCard = (startup: Startup, featured: boolean) => html`
  <article class="card ${startup.kind}${featured ? " featured" : ""}">
    ${Picture(startup)}
    <div class="card-body">
      ${CardTitle(startup)}
      <p class="card-text">${startup.description || startup.summary}</p>
      ${CardFooter(startup)}
    </div>
  </article>`;

export function StartupSection({ id, title, note, startups, visible, featureFirst }: Section) {
  if (!startups.length) return "";
  const cards = startups.map((startup, index) => StartupCard(startup, featureFirst && index === 0));
  const shown = featureFirst ? visible + 1 : visible;
  const hidden = cards.slice(shown);
  return html`
  <section id="${id}" class="${id}">
    ${SectionHeading({ title, count: startups.length, note })}
    <div class="grid">${cards.slice(0, shown)}</div>
    ${hidden.length > 0 && html`<details class="more"><summary>Show all ${startups.length}</summary><div class="grid">${hidden}</div></details>`}
  </section>`;
}

export const Masthead = (props: { updatedAt: string; focus: string; total: number; sections: Section[]; withKey: boolean; domainLookups: number }) => html`
  <header class="masthead">
    <div>
      <h1>${longDate(props.updatedAt)}</h1>
      <p class="subtitle">${props.total > 0 ? html`<b>${props.total}</b> new startups` : "No new startups"}${props.focus && ` in ${props.focus}`}</p>
    </div>
    <div class="masthead-actions">
      ${RefreshControl(props)}
      <nav class="jump-links">${props.sections.map((section) => JumpLink({ ...section, count: section.startups.length }))}</nav>
    </div>
  </header>`;

export interface NoticeProps {
  tone: "empty" | "error";
  label: string;
  title: string;
  body: string;
  steps: Step[];
  details?: string[];
  actions: Html;
}

export const Notice = ({ tone, label, title, body, steps, details = [], actions }: NoticeProps) => html`
  <section class="notice ${tone}">
    <span class="chip">${label}</span>
    <h2>${title}</h2>
    <p class="notice-body">${body}</p>
    ${steps.length > 0 && html`<ol class="steps">${steps.map(StepItem)}</ol>`}
    ${details.length > 0 && html`<pre class="details">${details.join("\n")}</pre>`}
    <div class="notice-actions">${actions}</div>
  </section>`;
