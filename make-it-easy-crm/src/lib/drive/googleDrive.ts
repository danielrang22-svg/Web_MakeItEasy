import { SignJWT, importPKCS8 } from "jose";

export const DEFAULT_DRIVE_PARENT_FOLDER_ID = "1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP";

export const PROJECT_DRIVE_SUBFOLDERS = [
  "Brief",
  "Contrato",
  "Cotizacion",
  "Disenos",
  "Imagenes de Referencia",
  "Brand y Assets",
  "Entregables y Manuales",
  "Facturacion y Pagos",
  "QA y Reportes",
] as const;

export function getDriveParentFolderId(): string {
  return process.env.GOOGLE_DRIVE_PARENT_FOLDER_ID?.trim() || DEFAULT_DRIVE_PARENT_FOLDER_ID;
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim() &&
      process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim()
  );
}

export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/|open\?id=)([a-zA-Z0-9_-]{10,})/);
  if (urlMatch) return urlMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function buildDriveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

async function getDriveAccessToken(): Promise<string> {
  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim();

  if (!clientEmail || !rawKey) {
    throw new Error(
      "Google Drive no está configurado en el servidor (faltan GOOGLE_DRIVE_CLIENT_EMAIL / GOOGLE_DRIVE_PRIVATE_KEY)."
    );
  }

  const privateKeyPem = rawKey.replace(/\\n/g, "\n");
  const key = await importPKCS8(privateKeyPem, "RS256");

  const jwt = await new SignJWT({
    scope: "https://www.googleapis.com/auth/drive",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "");
    throw new Error(`Error al autenticar con Google Drive (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("Google OAuth2 no devolvió access_token.");
  }

  return tokenData.access_token;
}

async function createDriveFolder(
  name: string,
  parentId: string,
  accessToken: string
): Promise<{ id: string; name: string }> {
  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [parentId],
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Error creando carpeta "${name}" en Drive (${res.status}): ${errText}`);
  }

  return (await res.json()) as { id: string; name: string };
}

export interface CreateDriveStructureResult {
  folderId: string;
  folderUrl: string;
  subfolders: Array<{ id: string; name: string }>;
}

export async function createProjectDriveStructure(
  projectFolderName: string,
  options?: {
    parentFolderId?: string;
    subfolders?: readonly string[];
    accessToken?: string;
  }
): Promise<CreateDriveStructureResult> {
  const parentId = options?.parentFolderId || getDriveParentFolderId();
  const subfolderNames = options?.subfolders || PROJECT_DRIVE_SUBFOLDERS;
  const token = options?.accessToken || (await getDriveAccessToken());

  const rootFolder = await createDriveFolder(projectFolderName, parentId, token);
  const subfolders = await Promise.all(
    subfolderNames.map((name) => createDriveFolder(name, rootFolder.id, token))
  );

  return {
    folderId: rootFolder.id,
    folderUrl: buildDriveFolderUrl(rootFolder.id),
    subfolders,
  };
}
