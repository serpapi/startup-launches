import { html, toHtml } from "../../lib/html.ts";
import { hueOf, initialsOf } from "../format.ts";
import { webUrl } from "../../lib/url.ts";
import type { Html } from "../../lib/html.ts";

export const Chip = (label: string) => label && html`<span class="chip">${label}</span>`;

export const Command = (command: string) => html`<code class="command">${command}</code>`;

export const AmountBadge = (amount: string) => amount && html`<span class="amount">${amount}</span>`;

export const Favicon = (site: string) =>
  site && html`<img class="favicon" src="https://www.google.com/s2/favicons?domain=${site}&sz=32" alt="" referrerpolicy="no-referrer">`;

export const Tile = (name: string) => html`<span class="tile" style="--hue:${hueOf(name)}">${initialsOf(name)}</span>`;

export const ExternalLink = (url: string, label: string, className = "") =>
  webUrl(url)
    ? html`<a class="${className}" href="${webUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    : html`<span class="${className}">${label}</span>`;

export const Image = (src: string, fallback: Html) =>
  html`<img src="${webUrl(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="${toHtml(fallback)}" onerror="this.outerHTML = this.dataset.fallback">`;
