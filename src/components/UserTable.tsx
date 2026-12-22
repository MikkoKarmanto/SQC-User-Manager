import { useMemo } from "react";
import type { SafeQUser } from "../types/safeq";
import type { SortField, SortDirection } from "./UserFilters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowDown, ArrowUp, ArrowUpDown, CreditCard, KeyRound, ShieldCheck, Users } from "lucide-react";

interface UserTableProps {
  users: SafeQUser[];
  onUserSelect?: (user: SafeQUser) => void;
  selectedUserIds?: Set<number>;
  onSelectionChange?: (selectedIds: Set<number>) => void;
  sortField?: SortField;
  sortDirection?: SortDirection;
  onSortChange?: (field: SortField) => void;
}

function UserTable({
  users,
  onUserSelect,
  selectedUserIds = new Set(),
  onSelectionChange,
  sortField = "userName",
  sortDirection = "asc",
  onSortChange,
}: UserTableProps) {
  const sortedUsers = useMemo(() => {
    return [...users].sort((a, b) => {
      let aVal = "";
      let bVal = "";

      switch (sortField) {
        case "userName":
          aVal = a.userName?.toLowerCase() || "";
          bVal = b.userName?.toLowerCase() || "";
          break;
        case "fullName":
          aVal = a.fullName?.toLowerCase() || "";
          bVal = b.fullName?.toLowerCase() || "";
          break;
        case "email":
          aVal = a.email?.toLowerCase() || "";
          bVal = b.email?.toLowerCase() || "";
          break;
      }

      const comparison = aVal.localeCompare(bVal);
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [users, sortField, sortDirection]);

  const handleSelectAll = (checked: boolean) => {
    if (!onSelectionChange) return;

    const newSelection = new Set(selectedUserIds);
    if (checked) {
      sortedUsers.forEach((u) => newSelection.add(u.id));
    } else {
      sortedUsers.forEach((u) => newSelection.delete(u.id));
    }
    onSelectionChange(newSelection);
  };

  const handleSelectUser = (userId: number, checked: boolean) => {
    if (!onSelectionChange) return;

    const newSelection = new Set(selectedUserIds);
    if (checked) {
      newSelection.add(userId);
    } else {
      newSelection.delete(userId);
    }
    onSelectionChange(newSelection);
  };

  const allSelected = sortedUsers.length > 0 && sortedUsers.every((u) => selectedUserIds.has(u.id));
  const someSelected = sortedUsers.some((u) => selectedUserIds.has(u.id)) && !allSelected;

  const renderSortableHeader = (label: string, field: SortField) => {
    const isSorted = sortField === field;
    const SortIcon = !isSorted ? ArrowUpDown : sortDirection === "asc" ? ArrowUp : ArrowDown;

    return (
      <TableHead>
        <button
          type="button"
          onClick={() => onSortChange?.(field)}
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
          title={onSortChange ? `Sort by ${label}` : undefined}
        >
          {label}
          <SortIcon className={`h-3.5 w-3.5 ${isSorted ? "text-primary" : "opacity-50"}`} />
        </button>
      </TableHead>
    );
  };

  if (users.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
        <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
        <p className="text-sm font-medium text-foreground">No matching users</p>
        <p className="mt-1 text-xs text-muted-foreground">Try adjusting your search or filter criteria.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            {onSelectionChange && (
              <TableHead className="w-10 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(input) => {
                    if (input) {
                      input.indeterminate = someSelected;
                    }
                  }}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  title={allSelected ? "Deselect all visible" : "Select all visible"}
                  aria-label={allSelected ? "Deselect all visible users" : "Select all visible users"}
                  className="h-4 w-4 cursor-pointer rounded border-input accent-primary"
                />
              </TableHead>
            )}
            {renderSortableHeader("Username", "userName")}
            {renderSortableHeader("Full Name", "fullName")}
            {renderSortableHeader("Email", "email")}
            <TableHead>Credentials</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedUsers.map((user) => {
            const isSelected = selectedUserIds.has(user.id);
            const cardCount = user.cards?.length ?? 0;
            const hasPin = Boolean(user.shortId);
            const hasOtp = Boolean(user.otp);
            const isExpired = user.isExpired === true;

            return (
              <TableRow
                key={user.id}
                data-state={isSelected ? "selected" : undefined}
                onClick={() => onUserSelect?.(user)}
                className={`${onUserSelect ? "cursor-pointer" : ""} ${isSelected ? "bg-primary/5 hover:bg-primary/10" : ""}`}
              >
                {onSelectionChange && (
                  <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => handleSelectUser(user.id, e.target.checked)}
                      title={`Select ${user.userName}`}
                      aria-label={`Select ${user.userName}`}
                      className="h-4 w-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </TableCell>
                )}
                <TableCell className="font-mono text-sm font-medium">{user.userName || "—"}</TableCell>
                <TableCell className="text-sm">{user.fullName || "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{user.email || "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cardCount > 0 && (
                      <Badge variant="secondary" className="gap-1 font-normal" title={`${cardCount} access card${cardCount !== 1 ? "s" : ""}`}>
                        <CreditCard className="h-3 w-3" />
                        {cardCount}
                      </Badge>
                    )}
                    {hasPin && (
                      <Badge variant="secondary" className="gap-1 font-normal" title="PIN is set">
                        <KeyRound className="h-3 w-3" />
                        PIN
                      </Badge>
                    )}
                    {hasOtp && (
                      <Badge variant="secondary" className="gap-1 font-normal" title="OTP is set">
                        <ShieldCheck className="h-3 w-3" />
                        OTP
                      </Badge>
                    )}
                    {cardCount === 0 && !hasPin && !hasOtp && <span className="text-xs text-muted-foreground">None</span>}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={
                      isExpired
                        ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                        : "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300"
                    }
                  >
                    {isExpired ? "Expired" : "Active"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <Button type="button" variant="outline" size="sm" onClick={() => onUserSelect?.(user)} title="View and edit user">
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground">
        <span>
          {users.length} user{users.length !== 1 ? "s" : ""}
          {onSelectionChange && selectedUserIds.size > 0 && <> • {selectedUserIds.size} selected</>}
        </span>
        <span className="hidden sm:inline">Click any row to view or edit details</span>
      </div>
    </div>
  );
}

export default UserTable;
