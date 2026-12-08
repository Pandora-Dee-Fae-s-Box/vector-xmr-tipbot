export interface VectorMessage {
  id: string;
  communityId?: string;
  channelId?: string;
  authorNpub: string;
  authorName: string;
  text: string;
  replyTo?: string;
}

export interface VectorAdapter {
  listen(handler: (msg: VectorMessage) => void): void;
  send(text: string, options?: { replyTo?: string }): Promise<void>;
}

export const SELF_NPUB = 'npub1k965facy8u3hpvezf9kuza37ulec7r8698h0s2rtxv74jpelv3eq24c2wt';
