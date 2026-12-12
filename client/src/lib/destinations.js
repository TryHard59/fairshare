export const HOME_PATH = '/groups';

/**
 * Where to send someone after they sign in: the page the route guard turned them away from,
 * search and hash included, or the groups list if they came to the sign-in page directly.
 */
export function destinationAfterSignIn(location) {
  const from = location.state?.from;
  if (from === undefined) {
    return HOME_PATH;
  }
  return `${from.pathname}${from.search}${from.hash}`;
}
