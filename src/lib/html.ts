const RAW = Symbol("raw");

export interface Html {
  readonly [RAW]: string;
}

export type Content = Html | string | number | false | null | undefined | readonly Content[];

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const escapeHtml = (value: string | number) => String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);

export const raw = (markup: string): Html => ({ [RAW]: markup });

export const toHtml = (fragment: Html) => fragment[RAW];

function render(value: Content): string {
  if (value === null || value === undefined || value === false) return "";
  if (Array.isArray(value)) return value.map(render).join("");
  if (typeof value === "object") return (value as Html)[RAW];
  return escapeHtml(value as string | number);
}

export function html(strings: TemplateStringsArray, ...values: Content[]): Html {
  return raw(strings.reduce((markup, string, index) => markup + string + render(values[index]), ""));
}
