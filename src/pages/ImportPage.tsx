import { useState, useCallback, useEffect, useRef } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import type { ImportUser, SafeQAuthProvider, SafeQUser } from "../types/safeq";
import { parseCsv, readFileAsText } from "../utils/csvParser";
import ImportGrid from "../components/ImportGrid";
import ResultsDialog from "../components/ResultsDialog";
import ConfirmDialog from "../components/ConfirmDialog";
import MessageBox from "../components/MessageBox";
import { createUsers, listAuthProviders } from "../services/safeqClient";
import { type CredentialType } from "../services/emailDelivery";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, X, AlertCircle, AlertTriangle, Download, FileSpreadsheet, Loader2 } from "lucide-react";

const SAMPLE_CSV = [
  "Username,FullName,Email,CardID,PIN,OTP,ProviderID",
  "jdoe@contoso.com,Jane Doe,jane.doe@contoso.com,12345678,1234,,",
  "asmith@contoso.com,Alex Smith,alex.smith@contoso.com,,,,",
].join("\n");

function ImportPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [users, setUsers] = useState<ImportUser[]>([]);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [providers, setProviders] = useState<SafeQAuthProvider[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<number | null>(null);
  const [autoGeneratePin, setAutoGeneratePin] = useState(false);
  const [autoGenerateOtp, setAutoGenerateOtp] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"upload" | "clear" | null>(null);
  const [resultsDialog, setResultsDialog] = useState<{
    open: boolean;
    type: CredentialType;
    results: Array<{ user: SafeQUser; success: boolean; error?: string; pin?: string; otp?: string }>;
    selectedUsers: SafeQUser[];
  }>({
    open: false,
    type: "pin",
    results: [],
    selectedUsers: [],
  });

  useEffect(() => {
    const fetchProviders = async () => {
      try {
        const response = await listAuthProviders();
        const providersList = Array.isArray(response) ? (response as SafeQAuthProvider[]) : [];
        setProviders(providersList);
      } catch (error) {
        console.error("Failed to load providers:", error);
      }
    };
    fetchProviders();
  }, []);

  useEffect(() => {
    if (users.length === 0) return;

    const updatedUsers = users.map((user) => {
      const hasProviderInRow = user.providerId !== undefined && user.providerId !== null;
      const hasDefaultProvider = selectedProviderId !== null;
      const needsProvider = !hasProviderInRow && !hasDefaultProvider;

      if (needsProvider) {
        return {
          ...user,
          errors: [...(user.errors || []).filter((e) => !e.includes("Provider ID")), "Provider ID is required (set default or add to CSV)"],
          isValid: false,
        };
      } else {
        const filteredErrors = (user.errors || []).filter((e) => !e.includes("Provider ID"));
        return {
          ...user,
          errors: filteredErrors,
          isValid: filteredErrors.length === 0,
        };
      }
    });

    setUsers(updatedUsers);
  }, [selectedProviderId]);

  const handleFileSelect = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(".csv")) {
        setParseErrors(["Please select a CSV file"]);
        return;
      }

      setStatusMessage(null);
      try {
        const content = await readFileAsText(file);
        const result = parseCsv(content);

        const validatedUsers = result.users.map((user) => {
          const hasProviderInRow = user.providerId !== undefined && user.providerId !== null;
          const hasDefaultProvider = selectedProviderId !== null;
          const needsProvider = !hasProviderInRow && !hasDefaultProvider;

          if (needsProvider) {
            return {
              ...user,
              errors: [...(user.errors || []), "Provider ID is required (set default or add to CSV)"],
              isValid: false,
            };
          }
          return user;
        });

        setUsers(validatedUsers);
        setLoadedFileName(file.name);
        setParseErrors(result.errors);
        setParseWarnings(result.warnings);
      } catch (error) {
        setParseErrors([`Failed to read file: ${error instanceof Error ? error.message : "Unknown error"}`]);
      }
    },
    [selectedProviderId]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDownloadSample = async () => {
    try {
      const path = await save({
        defaultPath: "safeq-users-template.csv",
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (path) {
        await writeTextFile(path, SAMPLE_CSV);
        setStatusMessage({ type: "success", text: `Sample CSV saved to ${path}` });
      }
    } catch (error) {
      setStatusMessage({ type: "error", text: `Failed to save sample CSV: ${error instanceof Error ? error.message : "Unknown error"}` });
    }
  };

  const executeUpload = async () => {
    setConfirmAction(null);
    const validUsers = users.filter((u) => u.isValid);
    if (validUsers.length === 0) {
      setStatusMessage({ type: "error", text: "No valid users to upload." });
      return;
    }

    const usersWithProvider = validUsers.map((user) => ({
      ...user,
      providerId: user.providerId ?? selectedProviderId ?? undefined,
    }));

    setIsUploading(true);
    setStatusMessage(null);

    try {
      const result = await createUsers(usersWithProvider, autoGeneratePin, autoGenerateOtp);
      const credentialType: CredentialType = autoGeneratePin ? "pin" : autoGenerateOtp ? "otp" : "pin";

      const dialogResults = result.results.map((item) => ({
        user: item.user as SafeQUser,
        success: item.success,
        error: item.error,
        pin: item.pin,
        otp: item.otp,
      }));

      setResultsDialog({
        open: true,
        type: credentialType,
        results: dialogResults,
        selectedUsers: validUsers.map((u) => ({
          id: 0,
          userName: u.userName,
          fullName: u.fullName,
          email: u.email,
          shortId: u.shortId,
          otp: u.otp,
          providerId: u.providerId ?? selectedProviderId ?? undefined,
        })),
      });

      if (result.failed === 0) {
        const remaining = users.filter((u) => !u.isValid);
        setUsers(remaining);
        if (remaining.length === 0) {
          setLoadedFileName(null);
        }
      }
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: `Upload failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const executeClear = () => {
    setConfirmAction(null);
    setUsers([]);
    setLoadedFileName(null);
    setParseErrors([]);
    setParseWarnings([]);
    setStatusMessage(null);
  };

  const validCount = users.filter((u) => u.isValid).length;
  const hasUsers = users.length > 0;

  return (
    <div className="container mx-auto max-w-7xl p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Import Users</h2>
          <p className="mt-1 text-sm text-muted-foreground">Bulk import users from a CSV file, review and edit rows, and create accounts in SAFEQ Cloud.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleDownloadSample}>
          <Download className="h-4 w-4" />
          Download Sample CSV
        </Button>
      </div>

      {statusMessage && (
        <MessageBox type={statusMessage.type} message={statusMessage.text} onDismiss={() => setStatusMessage(null)} />
      )}

      {/* Step 1: Default provider & CSV upload */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">1. Configure Provider &amp; Load CSV</CardTitle>
          <CardDescription>Choose a default authentication provider and load a CSV file</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-muted/30 p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <Label htmlFor="default-provider" className="text-sm font-medium whitespace-nowrap">
                Default Provider:
              </Label>
              <select
                id="default-provider"
                value={selectedProviderId || ""}
                onChange={(e) => setSelectedProviderId(e.target.value ? parseInt(e.target.value, 10) : null)}
                className="rounded-md border border-input bg-background px-3 py-1.5 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">None (ProviderID required in CSV)</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (#{p.id})
                  </option>
                ))}
              </select>
            </div>
            {selectedProviderId === null && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />
                Each row must specify a ProviderID when default is "None"
              </p>
            )}
          </div>

          <input ref={fileInputRef} id="file-upload" type="file" accept=".csv" onChange={handleFileInputChange} className="hidden" />

          {hasUsers ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-3 transition-colors ${
                isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/30 bg-muted/20"
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
            >
              <div className="flex items-center gap-2.5 text-sm">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                <span className="font-medium">{loadedFileName || "Manual entries"}</span>
                <span className="text-muted-foreground">• Drop another CSV here to replace</span>
              </div>
              <Button variant="outline" size="sm" type="button" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" />
                Load Different CSV
              </Button>
            </div>
          ) : (
            <div
              className={`rounded-lg border-2 border-dashed transition-colors ${
                isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/60 hover:bg-accent/40"
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
            >
              <div className="flex cursor-pointer flex-col items-center justify-center p-8" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mb-3 h-9 w-9 text-muted-foreground" />
                <p className="mb-1 text-sm font-medium">Drag and drop a CSV file here</p>
                <p className="mb-3 text-xs text-muted-foreground">or click to browse from your computer</p>
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  Browse Files
                </Button>
              </div>

              <div className="border-t bg-muted/30 px-6 py-3">
                <div className="flex flex-wrap items-start gap-6 text-xs">
                  <div>
                    <span className="font-semibold text-foreground">Required: </span>
                    <span className="text-muted-foreground">UPN or Username</span>
                  </div>
                  <div className="flex-1">
                    <span className="font-semibold text-foreground">Optional: </span>
                    <span className="text-muted-foreground">FullName, Email, CardID, PIN, OTP, ProviderID</span>
                  </div>
                  <span className="text-muted-foreground/80">Delimiter auto-detected</span>
                </div>
              </div>
            </div>
          )}

          {parseErrors.length > 0 && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex-1">
                <strong>Parsing Errors:</strong>
                <ul className="mt-1.5 list-inside list-disc space-y-1">
                  {parseErrors.map((error, i) => (
                    <li key={i}>{error}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {parseWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-md border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900 dark:border-yellow-900 dark:bg-yellow-950 dark:text-yellow-100">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex-1">
                <strong>Parsing Info:</strong>
                <ul className="mt-1.5 list-inside list-disc space-y-1">
                  {parseWarnings.map((warning, i) => (
                    <li key={i}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Review, edit & upload */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">2. Review &amp; Import Users</CardTitle>
              <CardDescription>Fix any validation errors inline, choose credential generation options, and upload</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="default" size="sm" onClick={() => setConfirmAction("upload")} disabled={isUploading || validCount === 0}>
                {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {isUploading ? "Uploading..." : `Upload ${validCount} Valid User${validCount !== 1 ? "s" : ""}`}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmAction("clear")} disabled={isUploading || !hasUsers}>
                <X className="h-4 w-4" />
                Clear All
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-5 rounded-md border bg-muted/20 px-4 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoGeneratePin}
                onChange={(e) => setAutoGeneratePin(e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-input accent-primary"
              />
              <span>Auto-generate PIN if empty</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoGenerateOtp}
                onChange={(e) => setAutoGenerateOtp(e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-input accent-primary"
              />
              <span>Auto-generate OTP if empty</span>
            </label>
          </div>

          <ImportGrid users={users} onUpdate={setUsers} defaultProviderId={selectedProviderId} />
        </CardContent>
      </Card>

      <ResultsDialog
        open={resultsDialog.open}
        onClose={() => setResultsDialog({ open: false, type: "pin", results: [], selectedUsers: [] })}
        type={resultsDialog.type}
        mode="import"
        results={resultsDialog.results}
        selectedUsers={resultsDialog.selectedUsers}
      />

      <ConfirmDialog
        open={confirmAction === "upload"}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title="Import valid users?"
        description={`Create ${validCount} valid user${validCount !== 1 ? "s" : ""} in SAFEQ Cloud?${
          autoGeneratePin || autoGenerateOtp
            ? `\nMissing ${[autoGeneratePin && "PINs", autoGenerateOtp && "OTPs"].filter(Boolean).join(" and ")} will be automatically generated.`
            : ""
        }`}
        confirmLabel={`Upload ${validCount} User${validCount !== 1 ? "s" : ""}`}
        isProcessing={isUploading}
        onConfirm={executeUpload}
      />

      <ConfirmDialog
        open={confirmAction === "clear"}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title="Clear staged users?"
        description={`Remove all ${users.length} staged row${users.length !== 1 ? "s" : ""} from the import grid?`}
        confirmLabel="Clear All"
        variant="destructive"
        onConfirm={executeClear}
      />
    </div>
  );
}

export default ImportPage;
