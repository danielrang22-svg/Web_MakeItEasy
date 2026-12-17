"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ComprasRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace("/finanzas");
    }, [router]);

    return (
        <div className="p-8 text-center text-sm text-muted-foreground">
            Redirigiendo a Finanzas...
        </div>
    );
}
