import type { Act } from "./mailbox";

// What Contact tells its mailbox. The mailbox's own script loads when the
// visitor gets near and fills these in; until then nothing listens.
export const signals = {
  play: (_act: Act, _at?: DOMRect) => {},
  setTyping: (_typing: boolean) => {},
  aim: (_on: boolean) => {},
};
