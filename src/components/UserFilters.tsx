import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, SlidersHorizontal, X } from "lucide-react";

export type SortField = "userName" | "fullName" | "email";
export type SortDirection = "asc" | "desc";

export interface FilterOptions {
  hasEmail?: boolean | null;
  hasCard?: boolean | null;
  hasPin?: boolean | null;
  hasOtp?: boolean | null;
}

interface UserFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
  totalUsers: number;
  filteredUsers: number;
}

function UserFilters({
  searchQuery,
  onSearchChange,
  filters,
  onFiltersChange,
  totalUsers,
  filteredUsers,
}: UserFiltersProps) {
  const [showFilters, setShowFilters] = useState(false);

  const handleFilterChange = (key: keyof FilterOptions, value: boolean | null) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const activeFilterCount = Object.values(filters).filter((v) => v !== null && v !== undefined).length;
  const hasActiveFilters = activeFilterCount > 0;

  const clearFilters = () => {
    onFiltersChange({
      hasEmail: null,
      hasCard: null,
      hasPin: null,
      hasOtp: null,
    });
  };

  const filterGroups: Array<{
    key: keyof FilterOptions;
    label: string;
    yesLabel: string;
    noLabel: string;
  }> = [
    { key: "hasEmail", label: "Email", yesLabel: "Has Email", noLabel: "No Email" },
    { key: "hasCard", label: "Card", yesLabel: "Has Card", noLabel: "No Card" },
    { key: "hasPin", label: "PIN", yesLabel: "Has PIN", noLabel: "No PIN" },
    { key: "hasOtp", label: "OTP", yesLabel: "Has OTP", noLabel: "No OTP" },
  ];

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search by username, name, or email..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 pr-9"
          />
          {searchQuery && (
            <button
              type="button"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => onSearchChange("")}
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant={showFilters || hasActiveFilters ? "secondary" : "outline"}
          size="sm"
          onClick={() => setShowFilters(!showFilters)}
          className="h-10 gap-2"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {hasActiveFilters && (
            <Badge variant="default" className="ml-0.5 h-5 min-w-[20px] justify-center px-1.5 text-[11px]">
              {activeFilterCount}
            </Badge>
          )}
        </Button>

        {(searchQuery || hasActiveFilters) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onSearchChange("");
              clearFilters();
            }}
            className="h-10 text-muted-foreground"
          >
            Reset
          </Button>
        )}
      </div>

      {showFilters && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border bg-muted/30 p-3.5">
          {filterGroups.map(({ key, label, yesLabel, noLabel }) => (
            <div key={key} className="flex items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mr-1">{label}:</span>
              <Button
                type="button"
                size="sm"
                variant={filters[key] === true ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => handleFilterChange(key, filters[key] === true ? null : true)}
              >
                {yesLabel}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={filters[key] === false ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => handleFilterChange(key, filters[key] === false ? null : false)}
              >
                {noLabel}
              </Button>
            </div>
          ))}

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 text-xs text-destructive hover:text-destructive" onClick={clearFilters}>
              Clear All
            </Button>
          )}
        </div>
      )}

      {(searchQuery || hasActiveFilters) && (
        <p className="text-xs font-medium text-muted-foreground">
          Showing {filteredUsers} of {totalUsers} user{totalUsers !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}

export default UserFilters;
