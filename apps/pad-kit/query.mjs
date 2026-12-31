/* SPDX-License-Identifier: MIT */
// Pure deep-link parser for Sample Zone & Pad Slicer (importable from Node tests).

export function parsePadKitQuery(search = "") {
  const qs = new URLSearchParams(typeof search === "string" ? search : "");
  const rawDetect = (qs.get("detect") || "").trim().toLowerCase();
  const rawSlices = Number(qs.get("slices") || 0);
  return {
    workspace: (qs.get("workspace") || "").trim(),
    source: (qs.get("source") || "").trim(),
    store_root: (qs.get("store_root") || "").trim(),
    slices: [4, 6, 8].includes(rawSlices) ? rawSlices : 0,
    detect: rawDetect === "1" || rawDetect === "true" || rawDetect === "yes",
  };
}
