import { HOUR_MS } from "../lib/time.ts";

export function timeAgo(date: string | null) {
  if (!date) return "";
  const hours = Math.round((Date.now() - new Date(date).getTime()) / HOUR_MS);
  if (hours < 1) return "just now";
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

export function lastUpdated(date: string) {
  const updated = new Date(date);
  const time = updated.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const isToday = updated.toDateString() === new Date().toDateString();
  return isToday ? `today at ${time}` : `${updated.toLocaleDateString("en-US", { weekday: "long" })} at ${time}`;
}

export const longDate = (date: string) => new Date(date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

export const timeSpan = (days: number) => (days <= 1 ? "last 24 hours" : `last ${days} days`);

export const initialsOf = (name: string) =>
  name
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

export const hueOf = (name: string) => [...name].reduce((hue, char) => (hue * 31 + char.charCodeAt(0)) % 360, 7);
