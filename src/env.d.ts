/** The woven journal: the demo in the public site, or your own in the private one. */
declare module '@texture' {
  const strata: { id: string; phase: string; grain: string }[];
  export default strata;
}

/** Name, description, and picture text of the site: the public ones, or your own. */
declare module '@identity' {
  const identity: { name: string; description: string; picture: string };
  export default identity;
}
