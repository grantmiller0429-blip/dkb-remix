import { useEffect, useState } from "react";
import { Archive, Download, Mail, MailOpen, Paperclip } from "lucide-react";
import type { MailboxMessage } from "@shared/types";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatDateDe } from "@/lib/format";

export function MailboxPage() {
  const { dataVersion, setUnreadMessages, toast } = useApp();
  const [messages, setMessages] = useState<MailboxMessage[]>([]);
  const [tab, setTab] = useState<"inbox" | "archived">("inbox");
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    api
      .messages()
      .then((res) => {
        setMessages(res.messages);
        setUnreadMessages(res.unreadCount);
        setSelectedId((prev) => prev || res.messages[0]?.id || "");
      })
      .catch(() => {});
  }, [dataVersion, setUnreadMessages]);

  const filtered = messages.filter((m) => (tab === "archived" ? m.archived : !m.archived));
  const selected = filtered.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  async function selectMessage(m: MailboxMessage) {
    setSelectedId(m.id);
    if (!m.read) {
      const res = await api.updateMessage(m.id, { read: true });
      setMessages((prev) => prev.map((x) => (x.id === m.id ? res.message : x)));
      setUnreadMessages(res.unreadCount);
    }
  }

  async function toggleArchive(m: MailboxMessage) {
    const res = await api.updateMessage(m.id, { archived: !m.archived });
    setMessages((prev) => prev.map((x) => (x.id === m.id ? res.message : x)));
    setUnreadMessages(res.unreadCount);
    toast(res.message.archived ? "Ins Archiv verschoben." : "In den Posteingang verschoben.", "info");
  }

  async function toggleRead(m: MailboxMessage) {
    const res = await api.updateMessage(m.id, { read: !m.read });
    setMessages((prev) => prev.map((x) => (x.id === m.id ? res.message : x)));
    setUnreadMessages(res.unreadCount);
  }

  function downloadAttachment(m: MailboxMessage) {
    const blob = new Blob([`${m.title}\n${formatDateDe(m.date)}\n\n${m.body}\n`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = m.attachmentName || "dkb-demo-dokument.txt";
    a.click();
    URL.revokeObjectURL(url);
    toast("Demo-Dokument heruntergeladen.", "info");
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("inbox")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            tab === "inbox"
              ? "bg-dkb text-white"
              : "border border-line bg-white text-muted dark:border-slate-700 dark:bg-[#0d1f36] dark:text-slate-300"
          }`}
        >
          Posteingang
        </button>
        <button
          type="button"
          onClick={() => setTab("archived")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            tab === "archived"
              ? "bg-dkb text-white"
              : "border border-line bg-white text-muted dark:border-slate-700 dark:bg-[#0d1f36] dark:text-slate-300"
          }`}
        >
          Archiv
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* List */}
        <div className="dkb-card overflow-hidden lg:col-span-5">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              Keine Nachrichten in diesem Ordner.
            </div>
          ) : (
            <ul className="divide-y divide-line dark:divide-slate-800">
              {filtered.map((m) => {
                const active = selected?.id === m.id;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => void selectMessage(m)}
                      className={`w-full px-5 py-4 text-left transition cursor-pointer ${
                        active
                          ? "bg-dkb-soft/70 dark:bg-sky-500/15"
                          : "hover:bg-canvas dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-dkb dark:text-sky-400">
                          {!m.read ? (
                            <span className="h-2 w-2 rounded-full bg-dkb" />
                          ) : null}
                          {m.category}
                        </span>
                        <span className="tabular-nums text-muted dark:text-slate-400">
                          {formatDateDe(m.date)}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-sm ${
                          m.read
                            ? "font-medium text-ink dark:text-slate-200"
                            : "font-bold text-ink dark:text-white"
                        }`}
                      >
                        {m.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted dark:text-slate-400">
                        {m.preview}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Reading Pane */}
        <div className="dkb-card p-6 lg:col-span-7">
          {selected ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4 dark:border-slate-800">
                <div>
                  <span className="rounded-full bg-dkb-soft px-2.5 py-0.5 text-xs font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300">
                    {selected.category}
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-ink dark:text-white">
                    {selected.title}
                  </h2>
                  <p className="mt-1 text-xs text-muted dark:text-slate-400">
                    Zugestellt am {formatDateDe(selected.date)}
                  </p>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleRead(selected)}
                    className="dkb-btn-secondary !px-3 !py-2 !text-xs"
                  >
                    {selected.read ? (
                      <>
                        <Mail className="h-3.5 w-3.5" /> Ungelesen
                      </>
                    ) : (
                      <>
                        <MailOpen className="h-3.5 w-3.5" /> Gelesen
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleArchive(selected)}
                    className="dkb-btn-secondary !px-3 !py-2 !text-xs"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {selected.archived ? "Wiederherstellen" : "Archivieren"}
                  </button>
                </div>
              </div>

              <div className="whitespace-pre-line text-sm leading-7 text-ink/90 dark:text-slate-200">
                {selected.body}
              </div>

              {selected.hasAttachment ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-4 dark:border-slate-700 dark:bg-slate-900/50">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Paperclip className="h-4 w-4 text-dkb" />
                    <span className="font-medium text-ink dark:text-white">
                      {selected.attachmentName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadAttachment(selected)}
                    className="dkb-btn-secondary !py-1.5 !text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Herunterladen
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-muted">
              Wähle eine Nachricht aus, um sie zu lesen.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
