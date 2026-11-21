import { html } from "../../lib/html.ts";
import { AmountBadge, Chip, ExternalLink, Favicon, Image, Tile } from "./atoms.ts";
import { lastUpdated, timeAgo } from "../format.ts";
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

export const RefreshControl = ({ updatedAt, hasKey }: { updatedAt: string; hasKey: boolean }) => html`
  <form class="refresh" method="post" action="/refresh" onsubmit="const b = this.querySelector('button'); b.disabled = true; b.textContent = 'Refreshing…'">
    <span class="updated">Updated ${lastUpdated(updatedAt)}<small>${hasKey ? "Refresh uses 2 SerpApi searches" : "Run npm run setup to add a SerpApi key"}</small></span>
    <button type="submit">Refresh</button>
  </form>`;

export const JumpLink = ({ id, count, label }: { id: string; count: number; label: string }) =>
  count > 0 && html`<a href="#${id}"><b>${count}</b> ${label}</a>`;

export const SectionHeading = ({ title, count, note }: { title: string; count: number; note: string }) => html`
  <div class="section-heading">
    <h2>${title} <span class="count">${count}</span></h2>
    <p>${note}</p>
  </div>`;
