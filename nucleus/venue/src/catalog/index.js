import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets.json");
export const catalog = JSON.parse(fs.readFileSync(file, "utf8"));

export function listAssets({ vertical, status, complianceClass } = {}) {
  return catalog.assets.filter(
    (a) =>
      (!vertical || a.vertical === vertical) &&
      (!status || a.status === status) &&
      (!complianceClass || a.complianceClass === complianceClass)
  );
}

export function getAsset(symbol) {
  return catalog.assets.find((a) => a.symbol.toUpperCase() === String(symbol).toUpperCase()) || null;
}

export function getMarket(symbol) {
  return catalog.markets.find((m) => m.symbol === symbol) || null;
}
