/**
 * The live audio streams of the voice chat (our microphone and what the other players send), by player id.
 * voiceP2p.ts registers them; useVoiceLevel.ts reads them to measure loudness for lip-sync. Plain module state,
 * never React state: nothing re-renders when a stream appears.
 */
const streams = new Map<string, MediaStream>();
const listeners = new Set<() => void>();

export function setVoiceStream(id: string, stream: MediaStream | null) {
  if (stream) streams.set(id, stream);
  else if (!streams.delete(id)) return;
  listeners.forEach((l) => l());
}
export const getVoiceStream = (id: string): MediaStream | null => streams.get(id) ?? null;
export function clearVoiceStreams() {
  if (!streams.size) return;
  streams.clear();
  listeners.forEach((l) => l());
}
export function onVoiceStreams(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
