// What the player asks before it does what you tapped. together.ts fills these in while you listen together; apart from that they do nothing.
export const room = {
  guest: false, // the host has the queue, so nothing goes on by itself here
  /** You tapped play, pause, or a place in the song. True: the host keeps that to themselves, so don't. */
  tap: (): boolean => false,
  /** You tapped Next or Previous. True: the host was asked to do it. */
  skip: (_forward: boolean): boolean => false,
};
