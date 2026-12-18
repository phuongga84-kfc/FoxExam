// Append revisions independently. Keep the matching versioned Markdown snapshots.
type Revision = { version: string; effectiveDate: string; material: boolean };
export const revisions: Record<"privacy" | "terms", Revision[]> = {
  privacy: [
    { version: "1.0", effectiveDate: "20/12/2026", material: true },
    { version: "1.1", effectiveDate: "20/12/2026", material: true },
  ],
  terms: [
    { version: "1.0", effectiveDate: "20/12/2026", material: true },
    { version: "1.1", effectiveDate: "20/12/2026", material: true },
  ],
};
export const versions = {
  privacyVersion: revisions.privacy.at(-1)!.version,
  termsVersion: revisions.terms.at(-1)!.version,
};
function validVersions(history: Revision[]) {
  const accepted = new Set<string>();
  for (const entry of history) {
    if (entry.material) accepted.clear();
    accepted.add(entry.version);
  }
  return accepted;
}
const terms = validVersions(revisions.terms),
  privacy = validVersions(revisions.privacy);
export function requiresConsent(
  entries?:
    | {
        termsVersion: string;
        privacyVersion: string;
        adult?: boolean | null;
        terms?: boolean | null;
        privacy?: boolean | null;
      }[]
    | null,
) {
  return !entries?.some(
    (e) =>
      e.adult &&
      e.terms &&
      e.privacy &&
      terms.has(e.termsVersion) &&
      privacy.has(e.privacyVersion),
  );
}
