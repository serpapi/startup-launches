import { html, toHtml } from "../../lib/html.ts";
import { hueOf, initialsOf } from "../format.ts";
import type { Html } from "../../lib/html.ts";

export const Chip = (label: string) => label && html`<span class="chip">${label}</span>`;

export const AmountBadge = (amount: string) => amount && html`<span class="amount">${amount}</span>`;

export const Favicon = (site: string) =>
  site && html`<img class="favicon" src="https://www.google.com/s2/favicons?domain=${site}&sz=32" alt="" referrerpolicy="no-referrer">`;

export const Tile = (name: string) => html`<span class="tile" style="--hue:${hueOf(name)}">${initialsOf(name)}</span>`;

export const ExternalLink = (url: string, label: string, className = "") =>
  html`<a class="${className}" href="${url}" target="_blank" rel="noopener">${label}</a>`;

export const Image = (src: string, fallback: Html) =>
  html`<img src="${src}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="${toHtml(fallback)}" onerror="this.outerHTML = this.dataset.fallback">`;
