import type { ProfileInstitutionLike } from "@/server/domain/institution-display";
import { isSelectableInstitution } from "@/server/domain/institution-normalization";
import { normalizeInstitutionText } from "@/server/domain/institutions";

export type ParticipatingInstitutionUnit = {
  key: string;
  code: string | null;
  name: string | null;
  provinceOrCity: string | null;
  isCanonical: boolean;
};

type RegistrationLike = {
  leaderUserId: string | null;
  participants: Array<{ userId: string; profile: ProfileInstitutionLike | null }>;
};

function institutionIdentity(value: string): string {
  return normalizeInstitutionText(value).toLocaleLowerCase("vi");
}

function labeledCode(value: string): string | null {
  const match = value.match(/^([A-Za-z]{2,4})\s*[—–-]\s+.+$/u);
  return match ? match[1].toUpperCase() : null;
}

function rememberProvince(unit: ParticipatingInstitutionUnit, provinceOrCity: string | null) {
  if (!unit.provinceOrCity && provinceOrCity) {
    unit.provinceOrCity = provinceOrCity;
  }
}

function leaderProfile(registration: RegistrationLike): ProfileInstitutionLike | null {
  if (!registration.leaderUserId) return null;
  return (
    registration.participants.find((participant) => participant.userId === registration.leaderUserId)?.profile ??
    null
  );
}

/**
 * Unique schools in one registration set.
 * A catalog school is one unit per code. Free text is one unit per normalized name,
 * unless that name or "CODE — name" already identifies a catalog school in the same set.
 */
export function indexParticipatingInstitutions(registrations: RegistrationLike[]): {
  units: ParticipatingInstitutionUnit[];
  resolve: (profile: ProfileInstitutionLike | null | undefined) => ParticipatingInstitutionUnit | null;
} {
  const canonical = new Map<string, ParticipatingInstitutionUnit>();
  const canonicalNames = new Map<string, string>();
  const custom = new Map<string, ParticipatingInstitutionUnit>();

  const consider = (profile: ProfileInstitutionLike | null | undefined) => {
    if (!profile) return;
    const provinceOrCity = profile.provinceOrCity?.trim() || null;
    if (
      profile.institutionRef?.code &&
      isSelectableInstitution(profile.institutionRef.code, profile.institutionRef.name)
    ) {
      const code = profile.institutionRef.code;
      const name = profile.institutionRef.name;
      const existing = canonical.get(code);
      if (!existing) {
        canonical.set(code, {
          key: `code:${code}`,
          code,
          name,
          provinceOrCity,
          isCanonical: true,
        });
      } else {
        rememberProvince(existing, provinceOrCity);
      }
      canonicalNames.set(institutionIdentity(name), code);
      canonicalNames.set(institutionIdentity(`${code} — ${name}`), code);
      return;
    }

    if (profile.institutionId && !profile.institutionRef) return;

    const raw =
      profile.customInstitutionName?.trim() ||
      profile.institution?.trim() ||
      (profile.institutionRef?.code
        ? `${profile.institutionRef.code} — ${profile.institutionRef.name}`
        : "");
    if (!raw) return;
    const identity = institutionIdentity(raw);
    const existing = custom.get(identity);
    if (!existing) {
      custom.set(identity, {
        key: `custom:${identity}`,
        code: null,
        name: raw,
        provinceOrCity,
        isCanonical: false,
      });
      return;
    }
    rememberProvince(existing, provinceOrCity);
  };

  for (const registration of registrations) {
    for (const participant of registration.participants) {
      consider(participant.profile);
    }
    consider(leaderProfile(registration));
  }

  for (const [identity, unit] of custom) {
    const prefixed = unit.name ? labeledCode(unit.name) : null;
    const code =
      (prefixed && canonical.has(prefixed) ? prefixed : null) ?? canonicalNames.get(identity) ?? null;
    if (!code) continue;
    const target = canonical.get(code);
    if (target) rememberProvince(target, unit.provinceOrCity);
    custom.delete(identity);
  }

  const units = [...canonical.values(), ...custom.values()];

  const resolve = (profile: ProfileInstitutionLike | null | undefined) => {
    if (!profile) return null;
    if (
      profile.institutionRef?.code &&
      isSelectableInstitution(profile.institutionRef.code, profile.institutionRef.name)
    ) {
      return canonical.get(profile.institutionRef.code) ?? null;
    }
    if (profile.institutionId && !profile.institutionRef) return null;
    const raw =
      profile.customInstitutionName?.trim() ||
      profile.institution?.trim() ||
      (profile.institutionRef?.code
        ? `${profile.institutionRef.code} — ${profile.institutionRef.name}`
        : "");
    if (!raw) return null;
    const identity = institutionIdentity(raw);
    const prefixed = labeledCode(raw);
    const code =
      (prefixed && canonical.has(prefixed) ? prefixed : null) ?? canonicalNames.get(identity) ?? null;
    if (code) return canonical.get(code) ?? null;
    return custom.get(identity) ?? null;
  };

  return { units, resolve };
}
