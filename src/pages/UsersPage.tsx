import { useCallback, useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { listAuthProviders, listUsersForProvider, generateBulkPins, generateBulkOtps, type BulkGenerationResult } from "../services/safeqClient";
import { type CredentialType } from "../services/emailDelivery";
import { extractUsers, type SafeQAuthProvider, type SafeQUser } from "../types/safeq";
import UserTable from "../components/UserTable";
import EditUserModal from "../components/EditUserModal";
import ResultsDialog from "../components/ResultsDialog";
import ConfirmDialog from "../components/ConfirmDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import UserFilters, { type FilterOptions, type SortField, type SortDirection } from "../components/UserFilters";
import BulkActionsBar from "../components/BulkActionsBar";
import MessageBox from "../components/MessageBox";
import { RefreshCw, Settings, Users } from "lucide-react";

interface ProviderData {
  provider: SafeQAuthProvider;
  users: SafeQUser[];
  isLoading: boolean;
  error: string | null;
}

function UsersPage() {
  const [providers, setProviders] = useState<SafeQAuthProvider[]>([]);
  const [providerData, setProviderData] = useState<Map<number, ProviderData>>(new Map());
  const [activeProviderId, setActiveProviderId] = useState<number | null>(null);
  const [isLoadingProviders, setIsLoadingProviders] = useState(false);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<SafeQUser | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<FilterOptions>({});
  const [sortField, setSortField] = useState<SortField>("userName");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [bulkAction, setBulkAction] = useState<"pin" | "otp" | null>(null);
  const [pendingBulkConfirm, setPendingBulkConfirm] = useState<"pin" | "otp" | null>(null);
  const [bulkMessage, setBulkMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (bulkMessage) {
      const timer = setTimeout(() => setBulkMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [bulkMessage]);

  const [resultsDialog, setResultsDialog] = useState<{
    open: boolean;
    type: CredentialType;
    results: Array<{ user: SafeQUser; success: boolean; value?: string; error?: string }>;
  }>({
    open: false,
    type: "pin",
    results: [],
  });

  const fetchProviders = useCallback(async () => {
    setIsLoadingProviders(true);
    setProvidersError(null);

    try {
      const response = await listAuthProviders();
      const providersList = Array.isArray(response) ? (response as SafeQAuthProvider[]) : [];
      setProviders(providersList);
      setLastFetchedAt(new Date());

      if (providersList.length > 0 && !activeProviderId) {
        setActiveProviderId(providersList[0].id);
      }
    } catch (err) {
      setProvidersError(toErrorMessage(err));
      setProviders([]);
    } finally {
      setIsLoadingProviders(false);
    }
  }, [activeProviderId]);

  const fetchUsersForProvider = useCallback(
    async (providerId: number) => {
      setProviderData((prev) => {
        const newMap = new Map(prev);
        const existing = newMap.get(providerId);
        const provider = existing?.provider ?? providers.find((p) => p.id === providerId);
        if (provider) {
          newMap.set(providerId, {
            provider,
            users: existing?.users ?? [],
            isLoading: true,
            error: null,
          });
        }
        return newMap;
      });

      try {
        const response = await listUsersForProvider(providerId);
        const usersList = extractUsers(response);

        setProviderData((prev) => {
          const newMap = new Map(prev);
          const provider = providers.find((p) => p.id === providerId);
          if (provider) {
            newMap.set(providerId, {
              provider,
              users: usersList,
              isLoading: false,
              error: null,
            });
          }
          return newMap;
        });

        return usersList;
      } catch (err) {
        setProviderData((prev) => {
          const newMap = new Map(prev);
          const existing = newMap.get(providerId);
          if (existing) {
            newMap.set(providerId, {
              ...existing,
              isLoading: false,
              error: toErrorMessage(err),
            });
          }
          return newMap;
        });
        return null;
      }
    },
    [providers]
  );

  useEffect(() => {
    fetchProviders();
  }, []);

  useEffect(() => {
    if (activeProviderId && !providerData.has(activeProviderId)) {
      fetchUsersForProvider(activeProviderId);
    }
  }, [activeProviderId, providerData, fetchUsersForProvider]);

  const handleTabChange = (tabId: string) => {
    const providerId = parseInt(tabId, 10);
    setActiveProviderId(providerId);
    setSelectedUserIds(new Set());
    setSearchQuery("");
    setFilters({});
  };

  const handleSortChange = (field: SortField, direction?: SortDirection) => {
    if (direction) {
      setSortField(field);
      setSortDirection(direction);
    } else {
      if (field === sortField) {
        setSortDirection(sortDirection === "asc" ? "desc" : "asc");
      } else {
        setSortField(field);
        setSortDirection("asc");
      }
    }
  };

  const filteredUsers = useMemo(() => {
    if (!activeProviderId) return [];

    const activeData = providerData.get(activeProviderId);
    if (!activeData) return [];

    let result = activeData.users;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (user) =>
          user.userName?.toLowerCase().includes(query) || user.fullName?.toLowerCase().includes(query) || user.email?.toLowerCase().includes(query)
      );
    }

    if (filters.hasEmail !== null && filters.hasEmail !== undefined) {
      result = result.filter((user) => (filters.hasEmail ? !!user.email : !user.email));
    }

    if (filters.hasCard !== null && filters.hasCard !== undefined) {
      result = result.filter((user) => (filters.hasCard ? user.cards && user.cards.length > 0 : !user.cards || user.cards.length === 0));
    }

    if (filters.hasPin !== null && filters.hasPin !== undefined) {
      result = result.filter((user) => (filters.hasPin ? !!user.shortId : !user.shortId));
    }

    if (filters.hasOtp !== null && filters.hasOtp !== undefined) {
      result = result.filter((user) => (filters.hasOtp ? !!user.otp : !user.otp));
    }

    return result;
  }, [activeProviderId, providerData, searchQuery, filters]);

  const selectedUsers = useMemo(() => {
    if (!activeProviderId) return [];
    const activeData = providerData.get(activeProviderId);
    if (!activeData) return [];

    return activeData.users.filter((user) => selectedUserIds.has(user.id));
  }, [activeProviderId, providerData, selectedUserIds]);

  const visibleSelectedCount = useMemo(() => {
    return filteredUsers.filter((user) => selectedUserIds.has(user.id)).length;
  }, [filteredUsers, selectedUserIds]);

  const executeBulkGeneration = async (type: "pin" | "otp") => {
    if (selectedUsers.length === 0) return;

    setPendingBulkConfirm(null);
    setBulkAction(type);
    setBulkMessage(null);

    const label = type === "pin" ? "PIN" : "OTP";

    try {
      const usersToUpdate = selectedUsers.map((user) => ({
        userName: user.userName,
        providerId: user.providerId || null,
      }));

      const result: BulkGenerationResult = type === "pin" ? await generateBulkPins(usersToUpdate) : await generateBulkOtps(usersToUpdate);

      const dialogResults = result.results.map((item) => {
        const fullUser = selectedUsers.find((u) => u.userName === (item.user as SafeQUser).userName);
        return {
          user: fullUser || (item.user as SafeQUser),
          success: item.success,
          value: item.value,
          error: item.error,
        };
      });

      setResultsDialog({
        open: true,
        type,
        results: dialogResults,
      });

      if (result.failed > 0) {
        setBulkMessage({
          type: "error",
          text: `${label} generation completed: ${result.success} successful, ${result.failed} failed`,
        });
      } else {
        setBulkMessage({
          type: "success",
          text: `Successfully generated ${label}s for ${result.success} user${result.success !== 1 ? "s" : ""}`,
        });
      }

      if (activeProviderId) {
        await fetchUsersForProvider(activeProviderId);
      }
    } catch (err) {
      setBulkMessage({
        type: "error",
        text: err instanceof Error ? err.message : `Failed to generate ${label}s`,
      });
    } finally {
      setBulkAction(null);
    }
  };

  const handleRefresh = async () => {
    if (activeProviderId) {
      const updatedUsers = await fetchUsersForProvider(activeProviderId);

      if (selectedUser && updatedUsers) {
        const updatedUser = updatedUsers.find((u) => u.id === selectedUser.id);
        if (updatedUser) {
          setSelectedUser(updatedUser);
        }
      }
    }
  };

  const handleRefreshAll = () => {
    fetchProviders();
    setProviderData(new Map());
  };

  const activeData = activeProviderId ? providerData.get(activeProviderId) : null;
  const totalUsers = activeData?.users.length || 0;

  return (
    <div className="container mx-auto max-w-7xl p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Users</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            View and manage users across authentication providers
            {lastFetchedAt && (
              <>
                {" "}• Updated {lastFetchedAt.toLocaleTimeString()}
                {activeData && !activeData.isLoading && (
                  <> • {filteredUsers.length !== totalUsers ? `${filteredUsers.length} of ${totalUsers}` : totalUsers} users</>
                )}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={!activeProviderId || activeData?.isLoading || isLoadingProviders}>
            <RefreshCw className={`h-4 w-4 ${activeData?.isLoading ? "animate-spin" : ""}`} />
            Refresh Current
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefreshAll} disabled={isLoadingProviders}>
            <RefreshCw className={`h-4 w-4 ${isLoadingProviders ? "animate-spin" : ""}`} />
            Refresh All
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          {providersError && (
            <div className="mb-4 space-y-3">
              <MessageBox type="error" message={providersError} onDismiss={() => setProvidersError(null)} autoDismiss={false} />
              <div className="flex items-center gap-2">
                <Link to="/settings" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Settings className="h-4 w-4" />
                  Open Settings
                </Link>
                <Button variant="ghost" size="sm" onClick={handleRefreshAll} disabled={isLoadingProviders}>
                  <RefreshCw className="h-4 w-4" />
                  Retry
                </Button>
              </div>
            </div>
          )}

          {bulkMessage && <MessageBox type={bulkMessage.type} message={bulkMessage.text} onDismiss={() => setBulkMessage(null)} className="mb-4" />}

          {isLoadingProviders && providers.length === 0 && <TableSkeleton />}

          {!providersError && !isLoadingProviders && providers.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
              <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <p className="text-sm font-medium">No authentication providers found</p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Configure your SAFEQ Cloud tenant URL and API key in Settings to load users.
              </p>
              <Link to="/settings" className={`${buttonVariants({ variant: "default", size: "sm" })} mt-4`}>
                <Settings className="h-4 w-4" />
                Open Settings
              </Link>
            </div>
          )}

          {providers.length > 0 && (
            <Tabs value={activeProviderId?.toString() || ""} onValueChange={handleTabChange}>
              <TabsList className="mb-4 flex-wrap h-auto">
                {providers.map((provider) => {
                  const data = providerData.get(provider.id);
                  const userCount = data?.users.length;
                  return (
                    <TabsTrigger key={provider.id} value={provider.id.toString()} className="gap-2">
                      {provider.name || `Provider ${provider.id}`}
                      {userCount !== undefined && (
                        <Badge variant="secondary" className="ml-1">
                          {userCount}
                        </Badge>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              {providers.map((provider) => {
                const tabData = providerData.get(provider.id);
                const isLoadingTab = !tabData || tabData.isLoading;

                return (
                  <TabsContent key={provider.id} value={provider.id.toString()} className="mt-0">
                    {tabData?.error && <MessageBox type="error" message={tabData.error} autoDismiss={false} className="mb-4" />}

                    {isLoadingTab && <TableSkeleton />}

                    {!tabData?.error && !isLoadingTab && tabData.users.length === 0 && (
                      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
                        <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
                        <p className="text-sm font-medium">No users found for this provider</p>
                        <p className="mt-1 text-xs text-muted-foreground">Users assigned to {provider.name || `Provider ${provider.id}`} will appear here.</p>
                      </div>
                    )}

                    {!isLoadingTab && tabData && tabData.users.length > 0 && (
                      <>
                        <UserFilters
                          searchQuery={searchQuery}
                          onSearchChange={setSearchQuery}
                          filters={filters}
                          onFiltersChange={setFilters}
                          totalUsers={totalUsers}
                          filteredUsers={filteredUsers.length}
                        />
                        <UserTable
                          users={filteredUsers}
                          onUserSelect={setSelectedUser}
                          selectedUserIds={selectedUserIds}
                          onSelectionChange={setSelectedUserIds}
                          sortField={sortField}
                          sortDirection={sortDirection}
                          onSortChange={(field) => handleSortChange(field)}
                        />
                        <BulkActionsBar
                          selectedCount={selectedUserIds.size}
                          visibleSelectedCount={visibleSelectedCount}
                          onGeneratePins={() => setPendingBulkConfirm("pin")}
                          onGenerateOtps={() => setPendingBulkConfirm("otp")}
                          onClearSelection={() => setSelectedUserIds(new Set())}
                          activeAction={bulkAction}
                        />
                      </>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          )}
        </CardContent>
      </Card>

      <EditUserModal key={selectedUser?.id} user={selectedUser} onClose={() => setSelectedUser(null)} onSuccess={handleRefresh} />
      <ResultsDialog
        open={resultsDialog.open}
        onClose={() => setResultsDialog({ ...resultsDialog, open: false })}
        type={resultsDialog.type}
        results={resultsDialog.results}
      />
      <ConfirmDialog
        open={pendingBulkConfirm !== null}
        onOpenChange={(open) => !open && setPendingBulkConfirm(null)}
        title={pendingBulkConfirm === "pin" ? "Generate PINs for selected users?" : "Generate OTPs for selected users?"}
        description={`This will generate new ${pendingBulkConfirm === "pin" ? "PINs" : "OTPs"} for ${selectedUsers.length} user${
          selectedUsers.length !== 1 ? "s" : ""
        } and overwrite any existing ${pendingBulkConfirm === "pin" ? "PIN" : "OTP"} values.`}
        confirmLabel={pendingBulkConfirm === "pin" ? `Generate ${selectedUsers.length} PIN${selectedUsers.length !== 1 ? "s" : ""}` : `Generate ${selectedUsers.length} OTP${selectedUsers.length !== 1 ? "s" : ""}`}
        onConfirm={() => pendingBulkConfirm && executeBulkGeneration(pendingBulkConfirm)}
      />
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-3 py-2" role="status" aria-label="Loading users">
      <div className="h-10 w-full animate-pulse rounded-md bg-muted" />
      <div className="overflow-hidden rounded-lg border">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
            <div className="h-4 w-4 animate-pulse rounded bg-muted" />
            <div className="h-4 w-36 animate-pulse rounded bg-muted" />
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
            <div className="h-4 flex-1 animate-pulse rounded bg-muted" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
            <div className="h-8 w-16 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Unable to reach SAFEQ Cloud. Confirm your tenant URL and API key.";
}

export default UsersPage;
