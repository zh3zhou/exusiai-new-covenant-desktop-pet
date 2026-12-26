// V2 originally encoded full-body turnarounds in these cells. Only enable
// eye tracking with the corresponding set of reviewed directional rows.
const expectedSlugs = ["exusiai-new-covenant", "young-exusiai", "apulupie"];

export function supportsGazeArt(manifest: unknown): boolean {
  if (!manifest || typeof manifest !== "object" || !("pets" in manifest)) return false;
  const { pets } = manifest;
  return (
    Array.isArray(pets) &&
    pets.length === expectedSlugs.length &&
    expectedSlugs.every((slug) =>
      pets.some(
        (p) =>
          p?.slug === slug &&
          p.directionMode === "gaze-v1" &&
          typeof p.sha256 === "string" &&
          /^[a-f0-9]{64}$/.test(p.sha256),
      ),
    )
  );
}

// Compile-time only: allow source checkouts with no character art (Mock),
// and never take an edition selector or asset path from the renderer URL.
const catalogs = import.meta.glob("../../../../assets/public/pets/manifest.json", {
  eager: true,
  import: "default",
});
export const hasGazeArt =
  import.meta.env.MODE === "portrait" || Object.values(catalogs).some(supportsGazeArt);
