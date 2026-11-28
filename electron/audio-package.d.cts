// Types for the portable package codec shared by the desktop app and the MCP server.
export const MAX_AUDIO: number;
export const MAX_PACKAGE: number;
export function digest(bytes: Uint8Array): string;
export function audioInfo(name: string, bytes: Uint8Array): { name: string; type: string; size: number; sha256: string };
export function safeRelative(value: string): string;
export function encodePackage(content: string, audio: { name: string; bytes: Uint8Array }, mode: 'bundle' | 'reference', reference?: string): Uint8Array;
export function decodePackage(bytes: Uint8Array): { content: string; audio: { name: string; type: string; size: number; sha256: string; mode: 'bundle' | 'reference'; path?: string }; bytes: Uint8Array };
