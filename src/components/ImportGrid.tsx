import { useState } from "react";
import type { ImportUser } from "../types/safeq";
import { validateImportUser } from "../types/safeq";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2 } from "lucide-react";

interface ImportGridProps {
  users: ImportUser[];
  onUpdate: (users: ImportUser[]) => void;
  defaultProviderId?: number | null;
}

function ImportGrid({ users, onUpdate, defaultProviderId = null }: ImportGridProps) {
  const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);
  const [editValue, setEditValue] = useState("");

  const editableFields: (keyof ImportUser)[] = ["userName", "fullName", "email", "cardId", "shortId", "otp", "providerId"];

  const revalidateRow = (row: ImportUser): ImportUser => {
    const errors = validateImportUser(row);
    const hasProviderInRow = row.providerId !== undefined && row.providerId !== null;
    if (!hasProviderInRow && defaultProviderId === null) {
      errors.push("Provider ID is required (set default or add to row)");
    }
    return {
      ...row,
      errors,
      isValid: errors.length === 0,
    };
  };

  const moveToNextField = (currentUserId: string, currentField: string, direction: "next" | "prev" = "next") => {
    const currentFieldIndex = editableFields.indexOf(currentField as keyof ImportUser);
    const currentUserIndex = users.findIndex((u) => u.id === currentUserId);

    if (currentFieldIndex === -1 || currentUserIndex === -1) return;

    let nextFieldIndex = direction === "next" ? currentFieldIndex + 1 : currentFieldIndex - 1;
    let nextUserIndex = currentUserIndex;

    if (nextFieldIndex >= editableFields.length) {
      nextFieldIndex = 0;
      nextUserIndex = currentUserIndex + 1;
    } else if (nextFieldIndex < 0) {
      nextFieldIndex = editableFields.length - 1;
      nextUserIndex = currentUserIndex - 1;
    }

    if (nextUserIndex >= 0 && nextUserIndex < users.length) {
      const nextUser = users[nextUserIndex];
      const nextField = editableFields[nextFieldIndex];
      handleCellClick(nextUser, nextField);
    }
  };

  const handleCellClick = (user: ImportUser, field: string) => {
    setEditingCell({ id: user.id, field });
    const value = user[field as keyof ImportUser];
    setEditValue(value !== undefined && value !== null ? String(value) : "");
  };

  const handleCellBlur = () => {
    if (!editingCell) return;

    const updatedUsers = users.map((user) => {
      if (user.id !== editingCell.id) return user;

      const updated: ImportUser = { ...user };
      if (editingCell.field === "providerId") {
        const parsed = parseInt(editValue, 10);
        updated.providerId = isNaN(parsed) ? undefined : parsed;
      } else {
        (updated as unknown as Record<string, unknown>)[editingCell.field] = editValue;
      }

      return revalidateRow(updated);
    });

    onUpdate(updatedUsers);
    setEditingCell(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!editingCell) return;

    if (e.key === "Tab") {
      e.preventDefault();
      handleCellBlur();
      moveToNextField(editingCell.id, editingCell.field, e.shiftKey ? "prev" : "next");
    } else if (e.key === "Enter") {
      handleCellBlur();
    } else if (e.key === "Escape") {
      setEditingCell(null);
    }
  };

  const handleAddRow = () => {
    const newUser = revalidateRow({
      id: crypto.randomUUID(),
      userName: "",
      fullName: "",
      email: "",
      cardId: "",
      shortId: "",
      otp: "",
      providerId: undefined,
      errors: [],
      isValid: false,
    });
    onUpdate([...users, newUser]);
  };

  const handleDeleteRow = (id: string) => {
    onUpdate(users.filter((u) => u.id !== id));
  };

  const cellHasError = (user: ImportUser, field: keyof ImportUser) => {
    if (user.isValid) return false;
    if (field === "userName") return !user.userName || user.userName.trim() === "";
    if (field === "providerId") {
      return user.errors.some((err) => err.toLowerCase().includes("provider"));
    }
    return false;
  };

  const renderCell = (user: ImportUser, field: keyof ImportUser) => {
    if (field === "errors" || field === "isValid" || field === "id") return null;

    const isEditing = editingCell?.id === user.id && editingCell?.field === field;
    const value = user[field];
    const displayValue = value !== undefined && value !== null ? String(value) : "";
    const hasError = cellHasError(user, field);
    const isMono = field === "userName" || field === "cardId" || field === "shortId" || field === "otp" || field === "providerId";

    return (
      <TableCell
        key={field}
        className={`p-0 align-middle ${hasError ? "border-l-2 border-l-destructive bg-destructive/5" : ""}`}
      >
        {isEditing ? (
          <input
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={handleCellBlur}
            onKeyDown={handleKeyDown}
            autoFocus
            className={`w-full bg-background px-3 py-2.5 text-sm outline-none ring-2 ring-inset ring-primary ${isMono ? "font-mono" : ""}`}
          />
        ) : (
          <div
            className={`flex min-h-[42px] cursor-text items-center px-3 py-2 text-sm hover:bg-accent/50 ${isMono ? "font-mono" : ""}`}
            onClick={() => handleCellClick(user, field)}
            title={displayValue || "Click to edit"}
          >
            {displayValue || (
              <span className="text-muted-foreground/60">
                {field === "providerId" && defaultProviderId !== null ? `Default (#${defaultProviderId})` : "—"}
              </span>
            )}
          </div>
        )}
      </TableCell>
    );
  };

  const validCount = users.filter((u) => u.isValid).length;
  const invalidCount = users.length - validCount;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAddRow}>
            <Plus className="h-4 w-4" />
            Add Row
          </Button>
          <span className="text-xs text-muted-foreground">Click any cell to edit • Tab to move between cells</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">{users.length} total</Badge>
          <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300">
            {validCount} valid
          </Badge>
          {invalidCount > 0 && (
            <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {invalidCount} with errors
            </Badge>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead>Username</TableHead>
              <TableHead>Full Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Card ID</TableHead>
              <TableHead>PIN</TableHead>
              <TableHead>OTP</TableHead>
              <TableHead>Provider ID</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-16 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                  No users staged yet. Upload a CSV file or click "Add Row" to enter users manually.
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id} className={!user.isValid ? "bg-destructive/5 hover:bg-destructive/10" : ""}>
                  {renderCell(user, "userName")}
                  {renderCell(user, "fullName")}
                  {renderCell(user, "email")}
                  {renderCell(user, "cardId")}
                  {renderCell(user, "shortId")}
                  {renderCell(user, "otp")}
                  {renderCell(user, "providerId")}
                  <TableCell className="py-2 align-middle">
                    {user.isValid ? (
                      <Badge
                        variant="outline"
                        className="border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300"
                      >
                        Valid
                      </Badge>
                    ) : (
                      <div className="space-y-1">
                        <Badge
                          variant="outline"
                          className="border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                        >
                          {user.errors.length} error{user.errors.length !== 1 ? "s" : ""}
                        </Badge>
                        <p className="max-w-[220px] text-xs text-destructive leading-snug">{user.errors.join("; ")}</p>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2 text-right align-middle">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteRow(user.id)}
                      title="Delete row"
                      aria-label={`Delete ${user.userName || "row"}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default ImportGrid;
