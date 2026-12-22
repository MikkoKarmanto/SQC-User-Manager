import { useState, useEffect } from "react";
import type { SafeQUser } from "../types/safeq";
import { updateUserCard, updateUserPin, updateUserShortId, generateUserPin, generateUserOtp } from "../services/safeqClient";
import { sendCredentialEmails, type CredentialType } from "../services/emailDelivery";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, Copy, Loader2, Mail, Plus, Trash2 } from "lucide-react";
import MessageBox from "./MessageBox";
import ConfirmDialog from "./ConfirmDialog";

interface EditUserModalProps {
  user: SafeQUser | null;
  onClose: () => void;
  onSuccess: () => void;
}

type PendingDelete =
  | { kind: "card"; cardId: string }
  | { kind: "pin" }
  | { kind: "otp" }
  | null;

function EditUserModal({ user, onClose, onSuccess }: EditUserModalProps) {
  const [newCard, setNewCard] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [generatedPin, setGeneratedPin] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState<CredentialType | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);

  useEffect(() => {
    if (error || successMessage) {
      const timer = setTimeout(() => {
        setError(null);
        setSuccessMessage(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error, successMessage]);

  useEffect(() => {
    if (!user) {
      setError(null);
      setSuccessMessage(null);
      setGeneratedOtp(null);
      setGeneratedPin(null);
      setSendingEmail(null);
      setNewCard("");
      setCopiedKey(null);
      setPendingDelete(null);
    }
  }, [user]);

  if (!user) {
    return null;
  }

  const currentCards = user.cards || [];
  const currentShortId = (generatedPin ?? user.shortId) || "";

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      setError("Failed to copy to clipboard");
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setPendingDelete(null);
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await updateUserCard(user.userName, user.providerId || null, null);
      setSuccessMessage(`Card ${cardId} deleted successfully`);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete card");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCard = async (cardId: string) => {
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await updateUserCard(user.userName, user.providerId || null, cardId);
      setSuccessMessage("Card updated successfully");
      setNewCard("");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update card");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGeneratePin = async () => {
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await generateUserPin(user.userName, user.providerId || null);
      setGeneratedPin(result.pin);
      setSuccessMessage(`PIN generated successfully: ${result.pin}`);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate PIN");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePin = async () => {
    setPendingDelete(null);
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await updateUserPin(user.userName, user.providerId || null, null);
      setGeneratedPin(null);
      setSuccessMessage("PIN deleted successfully");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete PIN");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateOtp = async () => {
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await generateUserOtp(user.userName, user.providerId || null);
      setGeneratedOtp(result.otp);
      setSuccessMessage(`OTP generated successfully: ${result.otp}`);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate OTP");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteOtp = async () => {
    setPendingDelete(null);
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await updateUserShortId(user.userName, user.providerId || null, null);
      setGeneratedOtp(null);
      setSuccessMessage("OTP deleted successfully");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete OTP");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendEmail = async (type: CredentialType) => {
    if (!user.email) {
      setError("User has no email address configured");
      setSuccessMessage(null);
      return;
    }

    const credentialValue = type === "pin" ? currentShortId : generatedOtp;
    if (!credentialValue) {
      setError(`No ${type.toUpperCase()} value available to send`);
      setSuccessMessage(null);
      return;
    }

    setSendingEmail(type);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await sendCredentialEmails(
        [
          {
            user,
            pinOverride: type === "pin" ? credentialValue : undefined,
            otpOverride: type === "otp" ? credentialValue : undefined,
          },
        ],
        type
      );

      if (result.success > 0) {
        setSuccessMessage(`${type.toUpperCase()} sent successfully to ${user.email}`);
      } else {
        setError(result.errors[0] || "Failed to send email");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setSendingEmail(null);
    }
  };

  const confirmDeleteContent = () => {
    if (!pendingDelete) return { title: "", description: "", onConfirm: () => {} };
    if (pendingDelete.kind === "card") {
      return {
        title: "Delete access card?",
        description: `Remove card "${pendingDelete.cardId}" from ${user.userName}?`,
        onConfirm: () => handleDeleteCard(pendingDelete.cardId),
      };
    }
    if (pendingDelete.kind === "pin") {
      return {
        title: "Delete PIN?",
        description: `Remove the current PIN for ${user.userName}? They will no longer be able to authenticate with it.`,
        onConfirm: handleDeletePin,
      };
    }
    return {
      title: "Delete OTP?",
      description: `Remove the current one-time password for ${user.userName}?`,
      onConfirm: handleDeleteOtp,
    };
  };

  const deleteDialog = confirmDeleteContent();

  return (
    <>
      <Dialog open={!!user} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>User Details</DialogTitle>
          </DialogHeader>

          {error && <MessageBox type="error" message={error} onDismiss={() => setError(null)} />}
          {successMessage && <MessageBox type="success" message={successMessage} onDismiss={() => setSuccessMessage(null)} />}

          <div className="flex-1 overflow-auto space-y-4 pr-1">
            {/* User Information */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">User Information</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Username</p>
                  {user.userName && user.userName.includes("@") ? (
                    <div className="font-mono break-all overflow-hidden">
                      <div>{user.userName.split("@")[0]}</div>
                      <div className="text-xs text-muted-foreground">@{user.userName.split("@")[1]}</div>
                    </div>
                  ) : (
                    <p className="font-mono break-all overflow-hidden">{user.userName || "—"}</p>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Full Name</p>
                  <p className="break-words overflow-hidden">{user.fullName || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Email</p>
                  <p className="font-mono break-all overflow-hidden">{user.email || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Department</p>
                  <p className="break-words overflow-hidden">{user.department || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Status</p>
                  <Badge
                    variant="outline"
                    className={
                      user.isExpired === true
                        ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                        : "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300"
                    }
                  >
                    {user.isExpired === true ? "Expired" : "Active"}
                  </Badge>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Groups</p>
                  <p className="overflow-hidden">
                    {user.groupIds && user.groupIds.length > 0 ? `${user.groupIds.length} group${user.groupIds.length !== 1 ? "s" : ""}` : "—"}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Card Management */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Card Management</CardTitle>
                <CardDescription className="text-xs">Manage user's access cards</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentCards.length > 0 ? (
                  <div className="space-y-2">
                    {currentCards.map((card) => (
                      <div key={card} className="flex items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2">
                        <span className="font-mono text-sm truncate">{card}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopy(`card-${card}`, card)}
                            title="Copy card ID"
                            aria-label={`Copy card ${card}`}
                          >
                            {copiedKey === `card-${card}` ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setPendingDelete({ kind: "card", cardId: card })}
                            disabled={isSubmitting}
                            title="Delete card"
                            aria-label={`Delete card ${card}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No cards assigned</p>
                )}
                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder="Enter new card ID"
                    value={newCard}
                    onChange={(e) => setNewCard(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && newCard.trim() && handleSaveCard(newCard)}
                    disabled={isSubmitting}
                    className="font-mono"
                  />
                  <Button type="button" onClick={() => handleSaveCard(newCard)} disabled={isSubmitting || !newCard.trim()}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* PIN Management */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">PIN</CardTitle>
                <CardDescription className="text-xs">Numeric authentication code</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-sm font-semibold transition-all duration-300 ${
                        isSubmitting && !sendingEmail ? "animate-pulse opacity-50" : ""
                      } ${!currentShortId ? "font-sans font-normal text-muted-foreground" : ""}`}
                    >
                      {currentShortId || "Not set"}
                    </span>
                    {currentShortId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2"
                        onClick={() => handleCopy("pin", currentShortId)}
                        title="Copy PIN"
                        aria-label="Copy PIN"
                      >
                        {copiedKey === "pin" ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {currentShortId && (
                      <Button
                        type="button"
                        onClick={() => handleSendEmail("pin")}
                        disabled={isSubmitting || sendingEmail !== null || !user.email}
                        size="sm"
                        variant="outline"
                        title={user.email ? "Send PIN via email" : "User has no email address configured"}
                      >
                        {sendingEmail === "pin" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                        Send
                      </Button>
                    )}
                    <Button type="button" onClick={handleGeneratePin} disabled={isSubmitting || sendingEmail !== null} size="sm">
                      Generate
                    </Button>
                    {currentShortId && (
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setPendingDelete({ kind: "pin" })}
                        disabled={isSubmitting || sendingEmail !== null}
                        size="sm"
                        title="Delete PIN"
                        aria-label="Delete PIN"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* OTP Management */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">OTP</CardTitle>
                <CardDescription className="text-xs">Alphanumeric one-time password (only visible when freshly generated)</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2">
                  <div className="flex items-center gap-2">
                    {generatedOtp ? (
                      <>
                        <span
                          className={`font-mono text-sm font-semibold transition-all duration-300 ${
                            isSubmitting && !sendingEmail ? "animate-pulse opacity-50" : ""
                          }`}
                        >
                          {generatedOtp}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2"
                          onClick={() => handleCopy("otp", generatedOtp)}
                          title="Copy OTP"
                          aria-label="Copy OTP"
                        >
                          {copiedKey === "otp" ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {user.otp ? "Set (hidden — generate to replace & view)" : "Not visible — generate to create & view"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {generatedOtp && (
                      <Button
                        type="button"
                        onClick={() => handleSendEmail("otp")}
                        disabled={isSubmitting || sendingEmail !== null || !user.email}
                        size="sm"
                        variant="outline"
                        title={user.email ? "Send OTP via email" : "User has no email address configured"}
                      >
                        {sendingEmail === "otp" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                        Send
                      </Button>
                    )}
                    <Button type="button" onClick={handleGenerateOtp} disabled={isSubmitting || sendingEmail !== null} size="sm">
                      Generate
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setPendingDelete({ kind: "otp" })}
                      disabled={isSubmitting || sendingEmail !== null}
                      size="sm"
                      title="Delete OTP"
                      aria-label="Delete OTP"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                "Close"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={deleteDialog.title}
        description={deleteDialog.description}
        confirmLabel="Delete"
        variant="destructive"
        isProcessing={isSubmitting}
        onConfirm={deleteDialog.onConfirm}
      />
    </>
  );
}

export default EditUserModal;
