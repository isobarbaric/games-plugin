import { randomUUID } from 'node:crypto';
import { PlayMode } from '../../src/model';
import type { CreateInput } from '../../src/listing-input';

export const draft = (overrides: Partial<CreateInput> = {}): CreateInput => ({
  title: 'Chess', play_mode: PlayMode.Multiplayer, request_key: randomUUID(), ...overrides,
});
