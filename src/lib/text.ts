const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'" };

export const decodeEntities = (text = "") => text.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (entity) => ENTITIES[entity]);

export const firstSentence = (text = "") => text.replace(/\s*Read more via.*$/i, "").split(/(?<=[a-z0-9)]\.)\s/)[0].trim();

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export const slugify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
