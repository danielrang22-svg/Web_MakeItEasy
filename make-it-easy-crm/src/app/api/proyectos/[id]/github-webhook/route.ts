import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { canUserEditProyecto } from "@/lib/proyectoAccess";

function getWebhookUrl(): string {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://crm.makeiteasycol.com").replace(/\/$/, "");
  return `${baseUrl}/api/github/webhook`;
}

async function fetchRepoHooks(repo: string, token: string) {
  const res = await fetch(`https://api.github.com/repos/${repo}/hooks`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return { ok: false as const, status: res.status, error: text, hooks: [] as any[] };
  }
  const hooks = await res.json();
  return { ok: true as const, status: res.status, hooks: Array.isArray(hooks) ? hooks : [] };
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await props.params;
  const proyecto = await prisma.proyecto.findUnique({
    where: { id },
    select: { id: true, githubRepo: true },
  });

  if (!proyecto) {
    return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  }

  const recentEvents = await prisma.bitacoraProyecto.findMany({
    where: {
      proyectoId: id,
      OR: [
        { autorEmail: "github-webhook@makeiteasycol.com" },
        { entrada: { startsWith: "Push en GitHub" } },
        { entrada: { startsWith: "PLAN_DE_TRABAJO.md" } },
        { entrada: { startsWith: "PR #" } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      autorNombre: true,
      entrada: true,
      createdAt: true,
    },
  });

  if (!proyecto.githubRepo) {
    return NextResponse.json({
      active: false,
      webhookUrl: getWebhookUrl(),
      canManage: false,
      recentEvents,
    });
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return NextResponse.json({
      active: false,
      webhookUrl: getWebhookUrl(),
      canManage: false,
      error: "GITHUB_TOKEN no configurado",
      recentEvents,
    });
  }

  const webhookUrl = getWebhookUrl();
  const hookRes = await fetchRepoHooks(proyecto.githubRepo, token);

  if (!hookRes.ok) {
    return NextResponse.json({
      active: false,
      webhookUrl,
      canManage: false,
      statusCode: hookRes.status,
      recentEvents,
    });
  }

  const matchedHook = hookRes.hooks.find(
    (h: any) => h.active && typeof h.config?.url === "string" && h.config.url.replace(/\/$/, "") === webhookUrl
  );

  return NextResponse.json({
    active: Boolean(matchedHook),
    webhookUrl,
    canManage: true,
    events: matchedHook?.events || [],
    hookId: matchedHook?.id || null,
    recentEvents,
  });
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await props.params;
  const canEdit = await canUserEditProyecto(id, auth.email, auth.role);
  if (!canEdit) {
    return NextResponse.json({ error: "Solo tienes permiso de lectura en este proyecto." }, { status: 403 });
  }
  const proyecto = await prisma.proyecto.findUnique({
    where: { id },
    select: { id: true, githubRepo: true },
  });

  if (!proyecto?.githubRepo) {
    return NextResponse.json({ error: "El proyecto no tiene repositorio GitHub vinculado" }, { status: 400 });
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "GITHUB_TOKEN no configurado en el servidor" }, { status: 500 });
  }

  const webhookUrl = getWebhookUrl();
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;

  const existing = await fetchRepoHooks(proyecto.githubRepo, token);
  if (existing.ok) {
    const matched = existing.hooks.find(
      (h: any) => typeof h.config?.url === "string" && h.config.url.replace(/\/$/, "") === webhookUrl
    );
    if (matched) {
      if (!matched.active) {
        await fetch(`https://api.github.com/repos/${proyecto.githubRepo}/hooks/${matched.id}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github.v3+json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            active: true,
            events: ["push", "pull_request", "issue_comment"],
          }),
        });
      }
      return NextResponse.json({ active: true, webhookUrl, alreadyExists: true });
    }
  }

  const createRes = await fetch(`https://api.github.com/repos/${proyecto.githubRepo}/hooks`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: "web",
      active: true,
      events: ["push", "pull_request", "issue_comment"],
      config: {
        url: webhookUrl,
        content_type: "json",
        insecure_ssl: "0",
        ...(webhookSecret ? { secret: webhookSecret } : {}),
      },
    }),
  });

  if (!createRes.ok) {
    const errBody = await createRes.json().catch(() => ({}));
    if (createRes.status === 422 && JSON.stringify(errBody).includes("already exists")) {
      return NextResponse.json({ active: true, webhookUrl, alreadyExists: true });
    }
    return NextResponse.json(
      { error: "No se pudo registrar el webhook en GitHub. Verifica permisos admin del token.", details: errBody },
      { status: createRes.status }
    );
  }

  const created = await createRes.json().catch(() => ({}));
  return NextResponse.json({ active: true, webhookUrl, hookId: created.id || null });
}
