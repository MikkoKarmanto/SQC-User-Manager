import { useEffect, useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import MessageBox from "../components/MessageBox";
import ConfirmDialog from "../components/ConfirmDialog";
import { exportCards, listAuthProviders, moveCards, previewCards, type CardMove } from "../services/safeqClient";
import type { SafeQAuthProvider } from "../types/safeq";
import { readFileAsText } from "../utils/csvParser";
import { Download, Eye, FileSpreadsheet, Loader2, Upload } from "lucide-react";

export default function CardMigrationPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [providers, setProviders] = useState<SafeQAuthProvider[]>([]);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [file, setFile] = useState<File>();
  const [isDragging, setIsDragging] = useState(false);
  const [rows, setRows] = useState<CardMove[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [completed, setCompleted] = useState(0);
  const [failed, setFailed] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; message: string }>();

  const ready = rows.filter((row) => !row.conflict);
  const skippedCount = rows.length - ready.length;
  const pendingCount = Math.max(0, ready.length - completed - Number(!!failed));
  const finished = !!failed || (ready.length > 0 && completed === ready.length);
  const progressPercent = ready.length > 0 ? Math.round((completed / ready.length) * 100) : 0;

  useEffect(() => {
    listAuthProviders()
      .then((result) => {
        if (!Array.isArray(result)) throw new Error("Invalid authentication provider list");
        setProviders(result);
      })
      .catch((error) => setMessage({ type: "error", message: String(error) }));
  }, []);

  function resetPreview() {
    setRows([]);
    setCompleted(0);
    setFailed("");
    setMessage(undefined);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setMessage({ type: "error", message: String(error) });
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function download() {
    const content = await exportCards(Number(source));
    const path = await save({ defaultPath: `cards-${source}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }] });
    if (path) {
      await writeTextFile(path, "\uFEFF" + content);
      setMessage({ type: "success", message: `Cards exported to ${path}` });
    }
  }

  async function preview() {
    resetPreview();
    if (!file) throw new Error("Select a card CSV first");
    setRows(await previewCards(Number(source), Number(target), await readFileAsText(file)));
  }

  function providerName(id: string) {
    return `${providers.find((p) => String(p.id) === id)?.name} (#${id})`;
  }

  async function migrate() {
    setConfirmOpen(false);
    for (const [index, item] of ready.entries()) {
      setProgress(`${index + 1} of ${ready.length}: ${item.source} → ${item.target}`);
      try {
        await moveCards(Number(source), Number(target), item);
        setCompleted(index + 1);
      } catch (error) {
        setFailed(item.source);
        throw new Error(`Stopped at ${item.source} to ${item.target}: ${String(error)}`);
      }
    }
    setMessage({ type: "success", message: `Verified card transfers for ${ready.length} users.` });
  }

  function handleSelectFile(nextFile: File | undefined) {
    if (!nextFile) return;
    if (!nextFile.name.toLowerCase().endsWith(".csv")) {
      setMessage({ type: "error", message: "Please select a CSV file." });
      return;
    }
    resetPreview();
    setFile(nextFile);
  }

  function providerSelect(isSource: boolean) {
    return (
      <label className="grid gap-1.5 text-sm font-medium min-w-[240px]">
        <span>{isSource ? "Source (Old) Provider" : "Target (New) Provider"}</span>
        <select
          className="rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={isSource ? source : target}
          disabled={busy}
          onChange={(event) => {
            resetPreview();
            const id = event.target.value;
            if (isSource) {
              setSource(id);
              if (target === id) setTarget("");
            } else {
              setTarget(id);
            }
          }}
        >
          <option value="">Select provider</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id} disabled={!isSource && String(p.id) === source}>
              {p.name} (#{p.id})
            </option>
          ))}
        </select>
      </label>
    );
  }

  const moved = new Set(ready.slice(0, completed).map((item) => item.source));

  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Card Migration</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Move access cards between existing users across authentication providers. No accounts are created or deleted.
        </p>
      </div>

      {message && <MessageBox type={message.type} message={message.message} onDismiss={() => setMessage(undefined)} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Step 1: Export */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">1. Export Source Cards</CardTitle>
            <CardDescription>Download all cards from the old provider as a backup and editing template</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              {providerSelect(true)}
              <Button variant="outline" disabled={busy || !source} onClick={() => run(download)}>
                {busy && !progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Export CSV
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Keep the original CSV secure. In a copy, edit <code className="rounded bg-muted px-1 py-0.5">TargetUsername</code> if needed. Treat all
              columns as text, keep every card row for each included user, and omit whole users to exclude them.
            </p>
          </CardContent>
        </Card>

        {/* Step 2: Upload & Preview */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">2. Select Target &amp; Preview CSV</CardTitle>
            <CardDescription>Choose the destination provider and load your edited migration CSV</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              {providerSelect(false)}
              <Button disabled={busy || !source || !target || !file} onClick={() => run(preview)}>
                {busy && !progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Preview Migration
              </Button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              disabled={busy}
              className="hidden"
              onChange={(event) => {
                handleSelectFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

            <div
              onClick={() => !busy && fileInputRef.current?.click()}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                if (!busy) handleSelectFile(event.dataTransfer.files[0]);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-3 text-sm transition-colors ${
                isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:border-primary/60 hover:bg-accent/40"
              } ${busy ? "pointer-events-none opacity-60" : ""}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {file ? <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" /> : <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />}
                <span className="truncate font-medium">{file ? file.name : "Drop card CSV here or click to browse"}</span>
              </div>
              <Button type="button" variant="secondary" size="sm" disabled={busy}>
                {file ? "Change" : "Browse"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Step 3: Preview & Migrate */}
      {rows.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">3. Review &amp; Execute Migration</CardTitle>
                <CardDescription>
                  {providerName(source)} → {providerName(target)}. Usernames must match exactly.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300">
                  {completed} moved
                </Badge>
                <Badge variant="secondary">{pendingCount} pending</Badge>
                {skippedCount > 0 && (
                  <Badge variant="outline" className="border-yellow-200 bg-yellow-50 text-yellow-800 dark:border-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300">
                    {skippedCount} skipped
                  </Badge>
                )}
                {failed && <Badge variant="destructive">1 failed</Badge>}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <MessageBox
              type="warning"
              autoDismiss={false}
              message="Test first: SAFEQ may accept only the first card in a multi-card update. Source cards are removed before assignment. A failed transfer stops the batch and may require manual recovery."
            />
            <div className="flex items-center justify-between gap-4">
              <Button variant="destructive" disabled={busy || finished || !ready.length} onClick={() => setConfirmOpen(true)}>
                Move cards for {ready.length} user{ready.length !== 1 ? "s" : ""}
              </Button>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Source username</TableHead>
                    <TableHead>Target username</TableHead>
                    <TableHead>Cards</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.source}>
                      <TableCell className="font-mono text-sm">{row.source}</TableCell>
                      <TableCell className="font-mono text-sm">{row.target}</TableCell>
                      <TableCell className="font-mono text-sm">{row.cards.join(", ")}</TableCell>
                      <TableCell>
                        {row.conflict ? (
                          <div className="space-y-1">
                            <Badge variant="outline" className="border-yellow-200 bg-yellow-50 text-yellow-800 dark:border-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300">
                              Skipped
                            </Badge>
                            <p className="text-xs text-muted-foreground">{row.conflict}</p>
                          </div>
                        ) : moved.has(row.source) ? (
                          <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300">
                            Verified
                          </Badge>
                        ) : failed === row.source ? (
                          <Badge variant="destructive">Failed</Badge>
                        ) : failed ? (
                          <Badge variant="secondary">Not attempted</Badge>
                        ) : (
                          <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300">
                            Ready
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm card migration"
        description={`Move all cards for ${ready.length} user${ready.length !== 1 ? "s" : ""} from ${providerName(source)} to ${providerName(target)}?\n\nSource cards are deleted first. Recovery is not guaranteed. Keep a secure backup of the original CSV.`}
        confirmLabel={`Move ${ready.length} User${ready.length !== 1 ? "s" : ""}`}
        variant="destructive"
        isProcessing={busy}
        onConfirm={() => run(migrate)}
      />

      <Dialog open={!!progress}>
        <DialogContent className="[&>button]:hidden max-w-md">
          <DialogTitle className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Moving cards
          </DialogTitle>
          <DialogDescription>{progress}. Do not close the application.</DialogDescription>
          <div className="space-y-1.5 pt-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all duration-300" style={{ width: `${progressPercent}%` }} />
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {completed} / {ready.length} completed ({progressPercent}%)
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
