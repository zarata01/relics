export const READABLE_RELIC_FORMAT: 'readable-relic/v1';
export const READABLE_EVENTS: Readonly<Record<string,string>>;
export function isReadableRelic(value: unknown): boolean;
export function readableStatPath(value: string): string;
export function normalizeRelicDefinition(input: any): any;
export function createReadableRelicDraft(input: any): any;
