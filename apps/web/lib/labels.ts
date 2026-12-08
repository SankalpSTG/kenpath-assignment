import type { ComponentDto } from "@kya/shared";
import type { Locale } from "@/i18n/request";

/** "रोटाव्हेटर (६ फूट) · 35-40 HP" */
export function componentName(c: Pick<ComponentDto, "nameMr" | "nameEn" | "hpRange">, locale: Locale): string {
  const name = locale === "mr" ? c.nameMr : c.nameEn;
  return c.hpRange ? `${name} · ${c.hpRange}` : name;
}

/** "कृषी यंत्र / अवजारे › ट्रॅक्टरचलित › 2WD › 35-40 HP › …" */
export function componentPath(c: ComponentDto, locale: Locale): string {
  const mr = locale === "mr";
  return [mr ? c.mainMr : c.mainEn, mr ? c.itemMr : c.itemEn, c.wheelDrive, c.hpRange, mr ? c.typeMr : c.typeEn, mr ? c.nameMr : c.nameEn]
    .filter((x): x is string => !!x)
    .join(" › ");
}
