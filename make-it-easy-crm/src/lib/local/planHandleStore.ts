"use client";

const DB_NAME = "mie-crm-plan-handles";
const STORE_NAME = "handles";

type DirHandleWithPerm = FileSystemDirectoryHandle & {
    queryPermission?: (opts: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
    requestPermission?: (opts: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
};

export function supportsDirectoryPicker(): boolean {
    return typeof window !== "undefined" && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
}

function openHandleDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function getSavedProjectDirHandle(proyectoId: string): Promise<FileSystemDirectoryHandle | null> {
    if (typeof indexedDB === "undefined") return null;
    try {
        const db = await openHandleDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const req = tx.objectStore(STORE_NAME).get(proyectoId);
            req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
            req.onerror = () => reject(req.error);
        });
    } catch {
        return null;
    }
}

export async function saveProjectDirHandle(proyectoId: string, handle: FileSystemDirectoryHandle): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    try {
        const db = await openHandleDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const req = tx.objectStore(STORE_NAME).put(handle, proyectoId);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    } catch {
        // ignore storage errors
    }
}

export async function ensureDirReadPermission(
    handle: FileSystemDirectoryHandle,
    interactive: boolean
): Promise<boolean> {
    const h = handle as DirHandleWithPerm;
    if (typeof h.queryPermission === "function") {
        const state = await h.queryPermission({ mode: "read" });
        if (state === "granted") return true;
    }
    if (interactive && typeof h.requestPermission === "function") {
        const state = await h.requestPermission({ mode: "read" });
        return state === "granted";
    }
    return false;
}

export async function pickAndSaveProjectDirHandle(proyectoId: string): Promise<FileSystemDirectoryHandle | null> {
    if (!supportsDirectoryPicker()) return null;
    const picker = (window as unknown as { showDirectoryPicker: (opts?: { mode?: "read" }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
    const handle = await picker({ mode: "read" });
    await saveProjectDirHandle(proyectoId, handle);
    return handle;
}

export async function readPlanFromDirectoryHandle(dirHandle: FileSystemDirectoryHandle): Promise<string> {
    try {
        const blueprintDir = await dirHandle.getDirectoryHandle("_BLUEPRINT");
        const fileHandle = await blueprintDir.getFileHandle("PLAN_DE_TRABAJO.md");
        const file = await fileHandle.getFile();
        return await file.text();
    } catch {
        const rootFile = await dirHandle.getFileHandle("PLAN_DE_TRABAJO.md");
        const file = await rootFile.getFile();
        return await file.text();
    }
}
