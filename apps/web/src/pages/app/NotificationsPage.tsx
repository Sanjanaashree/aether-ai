import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface NotificationRow {
  id: string;
  type: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);

  async function load() {
    const res = await apiRequest<{ notifications: NotificationRow[] }>("/api/notifications");
    setItems(res.notifications);
  }

  useEffect(() => {
    load().catch(() => null);
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bell className="h-6 w-6 text-cyan-400" /> Notifications
          </h1>
          <p className="text-xs text-zinc-400">
            Agent approvals, workflow completions, and system alerts.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await apiRequest("/api/notifications/read-all", { method: "POST" });
              load();
            }}
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              await apiRequest("/api/notifications", { method: "DELETE" });
              load();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear All
          </Button>
        </div>
      </div>

      <Card>
        {items.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">No notifications.</p>
        ) : (
          <div className="divide-y divide-white/8">
            {items.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        n.type === "SUCCESS"
                          ? "emerald"
                          : n.type === "WARNING"
                          ? "amber"
                          : n.type === "ERROR"
                          ? "rose"
                          : "cyan"
                      }
                    >
                      {n.type}
                    </Badge>
                    <span className={`font-semibold ${n.read ? "text-zinc-400" : "text-white"}`}>
                      {n.title}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-400">{n.message}</p>
                </div>
                {!n.read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await apiRequest(`/api/notifications/${n.id}/read`, { method: "PATCH" });
                      load();
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
