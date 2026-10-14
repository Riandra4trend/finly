// Reference data: default categories, the bank and e-wallet registry, and the
// capture source registry. Names and aliases only; bank codes stay NULL until
// verified (fact bank-codes-source). Android package names come only from the
// "Android package names for the source allowlist" table in
// docs/research/VERIFIED_FACTS.md (verified 2026-09-28); no email sender
// domain is verified yet, so none is listed.
import { DEFAULT_CATEGORIES } from '@finly/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from './client.ts';
import { captureSources, categories, registryEntries } from './schema/index.ts';

export interface RegistrySeed {
  code: string;
  kind: 'bank' | 'ewallet';
  name: string;
  shortName: string;
  aliases: string[];
}

export const REGISTRY_SEED: readonly RegistrySeed[] = [
  { code: 'bca', kind: 'bank', name: 'Bank Central Asia', shortName: 'BCA', aliases: ['bca', 'bank bca', 'bank central asia'] },
  { code: 'mandiri', kind: 'bank', name: 'Bank Mandiri', shortName: 'Mandiri', aliases: ['mandiri', 'bank mandiri', 'livin'] },
  { code: 'bri', kind: 'bank', name: 'Bank Rakyat Indonesia', shortName: 'BRI', aliases: ['bri', 'bank bri', 'bank rakyat indonesia', 'brimo'] },
  { code: 'bni', kind: 'bank', name: 'Bank Negara Indonesia', shortName: 'BNI', aliases: ['bni', 'bank bni', 'bank negara indonesia', 'wondr'] },
  { code: 'bsi', kind: 'bank', name: 'Bank Syariah Indonesia', shortName: 'BSI', aliases: ['bsi', 'bank syariah indonesia', 'byond'] },
  { code: 'cimb_niaga', kind: 'bank', name: 'Bank CIMB Niaga', shortName: 'CIMB Niaga', aliases: ['cimb', 'cimb niaga', 'octo'] },
  { code: 'permata', kind: 'bank', name: 'Bank Permata', shortName: 'Permata', aliases: ['permata', 'bank permata', 'permata me'] },
  { code: 'danamon', kind: 'bank', name: 'Bank Danamon', shortName: 'Danamon', aliases: ['danamon', 'bank danamon'] },
  { code: 'btn', kind: 'bank', name: 'Bank Tabungan Negara', shortName: 'BTN', aliases: ['btn', 'bank btn', 'bank tabungan negara'] },
  { code: 'ocbc', kind: 'bank', name: 'Bank OCBC Indonesia', shortName: 'OCBC', aliases: ['ocbc', 'ocbc nisp'] },
  { code: 'jago', kind: 'bank', name: 'Bank Jago', shortName: 'Jago', aliases: ['jago', 'bank jago'] },
  { code: 'seabank', kind: 'bank', name: 'SeaBank Indonesia', shortName: 'SeaBank', aliases: ['seabank', 'sea bank'] },
  { code: 'blu', kind: 'bank', name: 'blu by BCA Digital', shortName: 'blu', aliases: ['blu', 'bca digital'] },
  { code: 'gopay', kind: 'ewallet', name: 'GoPay', shortName: 'GoPay', aliases: ['gopay', 'go-pay'] },
  { code: 'ovo', kind: 'ewallet', name: 'OVO', shortName: 'OVO', aliases: ['ovo'] },
  { code: 'dana', kind: 'ewallet', name: 'DANA', shortName: 'DANA', aliases: ['dana'] },
  { code: 'shopeepay', kind: 'ewallet', name: 'ShopeePay', shortName: 'ShopeePay', aliases: ['shopeepay', 'shopee pay'] },
  { code: 'linkaja', kind: 'ewallet', name: 'LinkAja', shortName: 'LinkAja', aliases: ['linkaja', 'link aja'] },
];

export interface CaptureSourceSeed {
  code: string;
  name: string;
  kind: 'bank' | 'ewallet';
  registryCode: string;
  androidPackages: string[];
  /** Sender domains read from a real, DKIM-verified sample (docs/capture-templates.md); none yet. */
  emailSenderDomains?: string[];
  verifiedBy: string[];
}

/** Verified Android packages (VERIFIED_FACTS, "Android package names for the source allowlist"). */
export const CAPTURE_SOURCE_SEED: readonly CaptureSourceSeed[] = [
  { code: 'bca_mobile', name: 'BCA mobile', kind: 'bank', registryCode: 'bca', androidPackages: ['com.bca'], verifiedBy: ['pkg-bca-mobile'] },
  { code: 'mybca', name: 'myBCA', kind: 'bank', registryCode: 'bca', androidPackages: ['com.bca.mybca.omni.android'], verifiedBy: ['pkg-mybca'] },
  { code: 'livin', name: "Livin' by Mandiri", kind: 'bank', registryCode: 'mandiri', androidPackages: ['id.bmri.livin'], verifiedBy: ['pkg-livin'] },
  { code: 'brimo', name: 'BRImo', kind: 'bank', registryCode: 'bri', androidPackages: ['id.co.bri.brimo'], verifiedBy: ['pkg-brimo'] },
  { code: 'bni', name: 'wondr by BNI / BNI Mobile Banking', kind: 'bank', registryCode: 'bni', androidPackages: ['id.bni.wondr', 'src.com.bni'], verifiedBy: ['pkg-bni'] },
  { code: 'bsi', name: 'BYOND by BSI / BSI Mobile', kind: 'bank', registryCode: 'bsi', androidPackages: ['co.id.bankbsi.superapp', 'com.bsm.activity2'], verifiedBy: ['pkg-bsi'] },
  { code: 'jago', name: 'Jago', kind: 'bank', registryCode: 'jago', androidPackages: ['com.jago.digitalBanking'], verifiedBy: ['pkg-jago'] },
  { code: 'seabank', name: 'SeaBank', kind: 'bank', registryCode: 'seabank', androidPackages: ['id.co.bankbkemobile.digitalbank'], verifiedBy: ['pkg-seabank'] },
  { code: 'blu', name: 'blu by BCA Digital', kind: 'bank', registryCode: 'blu', androidPackages: ['com.bcadigital.blu'], verifiedBy: ['pkg-blu'] },
  { code: 'octo', name: 'OCTO by CIMB Niaga', kind: 'bank', registryCode: 'cimb_niaga', androidPackages: ['id.co.cimbniaga.mobile.android'], verifiedBy: ['pkg-octo'] },
  { code: 'permata', name: 'Permata ME', kind: 'bank', registryCode: 'permata', androidPackages: ['net.myinfosys.PermataMobileX'], verifiedBy: ['pkg-permata'] },
  { code: 'gopay', name: 'GoPay', kind: 'ewallet', registryCode: 'gopay', androidPackages: ['com.gojek.gopay'], verifiedBy: ['pkg-gopay'] },
  { code: 'ovo', name: 'OVO', kind: 'ewallet', registryCode: 'ovo', androidPackages: ['ovo.id'], verifiedBy: ['pkg-ovo'] },
  { code: 'dana', name: 'DANA', kind: 'ewallet', registryCode: 'dana', androidPackages: ['id.dana'], verifiedBy: ['pkg-dana'] },
  { code: 'shopeepay', name: 'ShopeePay', kind: 'ewallet', registryCode: 'shopeepay', androidPackages: ['com.shopeepay.id', 'com.shopee.id'], verifiedBy: ['pkg-shopeepay'] },
  { code: 'linkaja', name: 'LinkAja', kind: 'ewallet', registryCode: 'linkaja', androidPackages: ['com.telkom.mwallet'], verifiedBy: ['pkg-linkaja'] },
];

/**
 * Idempotent: inserts missing default categories, registry entries and capture
 * sources, and refreshes the verified identifiers (packages, sender domains,
 * fact ids) of existing capture sources so a newly verified one reaches every
 * database; an operator's enabled switch is never changed.
 */
export async function seedReferenceData(db: DbOrTx): Promise<void> {
  // Categories: parents first, then children with parent ids.
  const existing = await db.select({ id: categories.id, code: categories.code }).from(categories).where(isNull(categories.ownerUserId));
  const idByCode = new Map(existing.map((c) => [c.code, c.id]));
  const ordered = [...DEFAULT_CATEGORIES].sort((a, b) => Number(Boolean(a.parentCode)) - Number(Boolean(b.parentCode)));
  let sort = 0;
  for (const c of ordered) {
    sort += 1;
    if (idByCode.has(c.code)) continue;
    const parentId = c.parentCode ? (idByCode.get(c.parentCode) ?? null) : null;
    const [row] = await db
      .insert(categories)
      .values({ code: c.code, kind: c.kind, nameId: c.nameId, nameEn: c.nameEn, icon: c.icon, color: c.color, parentId, sortOrder: sort })
      .returning({ id: categories.id });
    if (row) idByCode.set(c.code, row.id);
  }

  const registryIds = new Map<string, string>();
  for (const [i, r] of REGISTRY_SEED.entries()) {
    await db
      .insert(registryEntries)
      .values({ code: r.code, kind: r.kind, name: r.name, shortName: r.shortName, aliases: r.aliases, sortOrder: i })
      .onConflictDoNothing();
  }
  for (const row of await db.select({ id: registryEntries.id, code: registryEntries.code }).from(registryEntries)) {
    registryIds.set(row.code, row.id);
  }
  for (const s of CAPTURE_SOURCE_SEED) {
    const identifiers = { androidPackages: s.androidPackages, emailSenderDomains: s.emailSenderDomains ?? [], verifiedBy: s.verifiedBy };
    await db
      .insert(captureSources)
      .values({ code: s.code, name: s.name, kind: s.kind, registryEntryId: registryIds.get(s.registryCode) ?? null, ...identifiers })
      .onConflictDoUpdate({ target: captureSources.code, set: identifiers });
  }
}

/** Id of a default category by code (throws when missing). */
export async function defaultCategoryId(db: DbOrTx, code: string): Promise<string> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.code, code), isNull(categories.ownerUserId)))
    .limit(1);
  if (!row) throw new Error(`default category ${code} is missing; run the seed`);
  return row.id;
}
