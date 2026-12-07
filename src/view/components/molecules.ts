import { html } from "../../lib/html.ts";
import { AmountBadge, Chip, Command, ExternalLink, Favicon, Image, Tile } from "./atoms.ts";
import { lastUpdated, timeAgo } from "../format.ts";
import type { Content, Html } from "../../lib/html.ts";
import type { Startup } from "../../types.ts";

export const Picture = ({ name, image, amount }: Startup) =>
  html`<div class="picture">${image ? Image(image, Tile(name)) : Tile(name)}${AmountBadge(amount)}</div>`;

export const CardTitle = ({ name, url, stage }: Startup) => html`
  <div class="card-title">
    <h3 title="${name}">${ExternalLink(url, name, "card-link")}</h3>
    ${Chip(stage)}
  </div>`;

export function CardFooter({ source, meta, publishedAt }: Startup) {
  const label = source.url ? ExternalLink(source.url, source.name) : html`<b>${source.name}</b>`;
  const detail = meta || timeAgo(publishedAt);
  return html`
  <div class="card-footer">
    ${Favicon(source.site)}
    <span class="source">${label}${detail && ` · ${detail}`}</span>
  </div>`;
}

export const RefreshButton = (status: Content = "") => html`
  <form class="refresh" method="post" action="/refresh" onsubmit="const b = this.querySelector('button'); b.disabled = true; b.textContent = 'Refreshing…'">
    ${status}
    <button type="submit">Refresh</button>
  </form>`;

// The search cost of one Refresh press: 2 for the funding news, plus the site lookups for new companies.
const refreshCost = (domainLookups: number) =>
  `Refresh uses 2 SerpApi searches${domainLookups > 0 ? `, plus up to ${domainLookups}, one per new company` : ""}`;

export const RefreshControl = ({ updatedAt, withKey, domainLookups }: { updatedAt: string; withKey: boolean; domainLookups: number }) =>
  RefreshButton(html`<span class="updated">Updated ${lastUpdated(updatedAt)}<small>${withKey ? refreshCost(domainLookups) : "Run startup-launches setup to add a SerpApi key"}</small></span>`);

export interface Step {
  text: string;
  command?: string;
}

export const StepItem = ({ text, command }: Step) => html`<li><span>${command && html`${Command(command)} `}${text}</span></li>`;

export const HomeLink = (label: Html | string = "Back to today's startups") => html`<a class="home-link" href="/">${label}</a>`;

export const JumpLink = ({ id, count, label }: { id: string; count: number; label: string }) =>
  count > 0 && html`<a href="#${id}"><b>${count}</b> ${label}</a>`;

export const SectionHeading = ({ title, count, note }: { title: string; count: number; note: string }) => html`
  <div class="section-heading">
    <h2>${title} <span class="count">${count}</span></h2>
    <p>${note}</p>
  </div>`;

export interface Note {
  label: string;
  text: string;
  problem: boolean;
}

export const Notes = (notes: Note[]) =>
  notes.length > 0 &&
  html`<ul class="notes">${notes.map(({ label, text, problem }) => html`<li class="note${problem ? " problem" : ""}">${Chip(label)}<span>${text}</span></li>`)}</ul>`;
