/**
 * Every query key in the app, so a mutation invalidates exactly the data it changed and no
 * component spells a key by hand.
 */
export const queryKeys = {
  session: ['session'],
};
