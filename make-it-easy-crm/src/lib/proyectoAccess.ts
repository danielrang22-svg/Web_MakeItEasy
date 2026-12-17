import prisma from "@/lib/prisma";

export type ProjectAccessMode = "admin" | "editor" | "delegated" | "readonly";

export interface ProjectAccessResult {
  canView: boolean;
  canEdit: boolean;
  accessMode: ProjectAccessMode;
  isShared: boolean;
  developers: string[];
}

export function parseDevEmails(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Pure access calculator:
 * - Admin (Daniel / Luis): full view & edit on every project.
 * - Developer (Cristian): full view & edit on assigned/shared projects,
 *   full view & edit on delegated projects when an active delegation exists,
 *   and read-only view on all other projects.
 */
export function getProjectAccess(input: {
  userEmail: string;
  userRole: string;
  desarrolladorEmail: string | null | undefined;
  activeGrantorEmails?: string[];
}): ProjectAccessResult {
  const developers = parseDevEmails(input.desarrolladorEmail);
  const isShared = developers.length > 1;
  const userNorm = input.userEmail.trim().toLowerCase();

  if (input.userRole === "admin") {
    return { canView: true, canEdit: true, accessMode: "admin", isShared, developers };
  }

  if (developers.includes(userNorm)) {
    return { canView: true, canEdit: true, accessMode: "editor", isShared, developers };
  }

  const grantors = (input.activeGrantorEmails || []).map((g) => g.trim().toLowerCase());
  const hasDelegationForProject =
    grantors.length > 0 &&
    (developers.length === 0 || developers.some((d) => grantors.includes(d)));

  if (hasDelegationForProject) {
    return { canView: true, canEdit: true, accessMode: "delegated", isShared, developers };
  }

  return { canView: true, canEdit: false, accessMode: "readonly", isShared, developers };
}

export function isDelegationActiveAt(
  delegation: { activo: boolean; fechaFin?: Date | string | null },
  now: Date = new Date()
): boolean {
  if (!delegation.activo) return false;
  if (!delegation.fechaFin) return true;
  const end = typeof delegation.fechaFin === "string" ? new Date(delegation.fechaFin) : delegation.fechaFin;
  return !Number.isNaN(end.getTime()) && end.getTime() >= now.getTime();
}

export async function getActiveGrantorsForUser(delegadoEmail: string): Promise<string[]> {
  try {
    const rows = await prisma.delegacionAcceso.findMany({
      where: {
        delegadoEmail: delegadoEmail.trim().toLowerCase(),
        activo: true,
      },
      select: { otorgadoPorEmail: true, activo: true, fechaFin: true },
    });
    const now = new Date();
    return rows.filter((r) => isDelegationActiveAt(r, now)).map((r) => r.otorgadoPorEmail.toLowerCase());
  } catch {
    return [];
  }
}

export async function canUserEditProyecto(
  proyectoId: string,
  userEmail: string,
  userRole: string
): Promise<boolean> {
  if (userRole === "admin") return true;
  const [proyecto, grantors] = await Promise.all([
    prisma.proyecto.findUnique({
      where: { id: proyectoId },
      select: { desarrolladorEmail: true },
    }),
    getActiveGrantorsForUser(userEmail),
  ]);
  if (!proyecto) return false;
  return getProjectAccess({
    userEmail,
    userRole,
    desarrolladorEmail: proyecto.desarrolladorEmail,
    activeGrantorEmails: grantors,
  }).canEdit;
}
