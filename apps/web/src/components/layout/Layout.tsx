import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Menu,
  X,
  Command,
  Bot,
  Users,
  Briefcase,
  Calendar,
  FileText,
  BarChart3,
  Bell,
  Settings,
  LogOut,
  User,
  Search,
  Home,
} from "lucide-react";
import { LogoSmall } from "@/components/brand/LogoMark";
import { ProtectedImage } from "@/components/ProtectedImage";
import { useAuthStore } from "@/lib/authStore";
import { api, getApiOrigin } from "@/lib/api";
import { io } from "socket.io-client";
import { useFocusTrap } from "@/hooks/useFocusTrap";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  link?: string | null;
};

const navItems = [
  { path: "/", label: "Dashboard", icon: Home },
  { path: "/ai-recruiter", label: "AI Recruiter", icon: Bot },
  { path: "/jobs", label: "Jobs", icon: Briefcase },
  { path: "/candidates", label: "Candidates", icon: Users },
  {
    path: "/resume-intelligence",
    label: "Resume Intelligence",
    icon: FileText,
  },
  { path: "/interviews", label: "Interviews", icon: Calendar },
  { path: "/job-publishing", label: "Job Publishing", icon: FileText },
  { path: "/analytics", label: "Analytics", icon: BarChart3 },
  { path: "/notifications", label: "Notifications", icon: Bell },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const previousSidebarOpen = useRef(false);
  const keySequence = useRef<{ key: string; at: number } | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchDialogRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();
  useFocusTrap(searchDialogRef, searchOpen);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const retryWorkspaceRequests = async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      return;
    }
    setIsOnline(true);
    await queryClient.invalidateQueries();
  };
  const accessToken = useAuthStore((state) => state.accessToken);

  const {
    data: notificationData,
    isLoading: notificationsLoading,
    isError: notificationsError,
    refetch: refetchNotifications,
  } = useQuery<{ notifications: NotificationItem[]; unreadCount: number }>({
    queryKey: ["notifications"],
    queryFn: () =>
      api
        .get<{ notifications: NotificationItem[]; unreadCount: number }>(
          "/notifications",
        )
        .then((response) => response.data),
    enabled: Boolean(accessToken),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  const notifications = notificationData?.notifications ?? [];
  const unreadCount = notificationData?.unreadCount ?? 0;

  useEffect(() => {
    if (!accessToken) return;
    const socket = io(getApiOrigin(), {
      path: "/socket.io",
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });
    const refreshNotifications = () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    };
    socket.on("notifications:new", refreshNotifications);
    socket.on("notifications:unread-count", refreshNotifications);
    return () => {
      socket.off("notifications:new", refreshNotifications);
      socket.off("notifications:unread-count", refreshNotifications);
      socket.disconnect();
    };
  }, [accessToken, queryClient]);
  const markAllRead = useMutation({
    mutationFn: () => api.patch("/notifications/mark-all-read", {}),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/mark-read/${id}`, {}),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (
        event.key === "?" &&
        !["INPUT", "TEXTAREA"].includes((event.target as HTMLElement).tagName)
      ) {
        event.preventDefault();
        navigate("/shortcuts");
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (event.target as HTMLElement).tagName,
        )
      ) {
        const now = Date.now();
        const previous = keySequence.current;
        if (previous && now - previous.at < 900 && previous.key === "g") {
          const target =
            event.key.toLowerCase() === "d"
              ? "/"
              : event.key.toLowerCase() === "j"
                ? "/jobs"
                : event.key.toLowerCase() === "c"
                  ? "/candidates"
                  : null;
          if (target) {
            event.preventDefault();
            navigate(target);
          }
          keySequence.current = null;
        } else {
          keySequence.current =
            event.key.toLowerCase() === "g" ? { key: "g", at: now } : null;
        }
      }
      if (event.key === "Escape") {
        setSidebarOpen(false);
        setProfileMenuOpen(false);
        setNotificationsOpen(false);
        setSearchOpen(false);
      }
      if (sidebarOpen && event.key === "Tab" && sidebarRef.current) {
        const controls = Array.from(
          sidebarRef.current.querySelectorAll<HTMLElement>(
            "a[href], button:not([disabled])",
          ),
        );
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [navigate, sidebarOpen]);

  useEffect(() => {
    if (sidebarOpen) sidebarRef.current?.removeAttribute("inert");
    else sidebarRef.current?.setAttribute("inert", "");
    if (sidebarOpen)
      sidebarRef.current
        ?.querySelector<HTMLElement>("button, a[href]")
        ?.focus();
    else if (previousSidebarOpen.current) menuButtonRef.current?.focus();
    previousSidebarOpen.current = sidebarOpen;
  }, [sidebarOpen]);

  useEffect(() => {
    setSidebarOpen(false);
    setProfileMenuOpen(false);
    setNotificationsOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target))
        setProfileMenuOpen(false);
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      )
        setNotificationsOpen(false);
      if (searchRef.current && !searchRef.current.contains(target))
        setSearchOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const commandSearchText = search.trim();
  const commandJobs = useQuery<{
    jobs: Array<{ id: string; title: string; department?: string | null }>;
  }>({
    queryKey: ["command-search-jobs", commandSearchText],
    queryFn: () =>
      api
        .get<{
          jobs: Array<{
            id: string;
            title: string;
            department?: string | null;
          }>;
        }>(
          `/jobs?page=1&pageSize=8&search=${encodeURIComponent(commandSearchText)}`,
        )
        .then((response) => response.data),
    enabled: searchOpen && commandSearchText.length >= 2,
    staleTime: 10_000,
  });
  const commandCandidates = useQuery<{
    candidates: Array<{
      id: string;
      fullName: string | null;
      email: string | null;
    }>;
  }>({
    queryKey: ["command-search-candidates", commandSearchText],
    queryFn: () =>
      api
        .get<{
          candidates: Array<{
            id: string;
            fullName: string | null;
            email: string | null;
          }>;
        }>(
          `/candidates?page=1&pageSize=8&search=${encodeURIComponent(commandSearchText)}`,
        )
        .then((response) => response.data),
    enabled: searchOpen && commandSearchText.length >= 2,
    staleTime: 10_000,
  });
  const commands = useMemo(() => {
    const matchingRecords =
      commandSearchText.length >= 2
        ? [
            ...(commandJobs.data?.jobs ?? []).map((job) => ({
              label: job.title,
              hint: `Job${job.department ? ` · ${job.department}` : ""}`,
              path: `/jobs/${job.id}`,
            })),
            ...(commandCandidates.data?.candidates ?? []).map((candidate) => ({
              label: candidate.fullName || "Name not found",
              hint: `Candidate · ${candidate.email ?? "Email not found"}`,
              path: `/candidates/${candidate.id}`,
            })),
          ]
        : [];
    const actions = [
      ...navItems.map((item) => ({
        label: `Go to ${item.label}`,
        hint: item.path,
        path: item.path,
      })),
      { label: "Create a job", hint: "New job", path: "/jobs?create=1" },
      {
        label: "Upload resumes",
        hint: "Resume Intelligence",
        path: "/resume-intelligence",
      },
      { label: "Review candidates", hint: "Candidates", path: "/candidates" },
    ].filter((item) =>
      `${item.label} ${item.hint}`
        .toLowerCase()
        .includes(commandSearchText.toLowerCase()),
    );
    return [...matchingRecords, ...actions];
  }, [commandSearchText, commandJobs.data, commandCandidates.data]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const openPath = (path: string) => {
    setSearchOpen(false);
    setSearch("");
    navigate(path);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isActive ? "bg-tint text-ink border-l-[3px] border-accent pl-[9px]" : "text-muted hover:text-ink hover:bg-tint"}`;

  return (
    <div className="min-h-screen bg-white">
      <header className="fixed top-0 left-0 right-0 h-14 bg-white border-b border-hairline z-40 flex items-center px-3 sm:px-4">
        <div className="flex items-center gap-3 w-full max-w-screen-2xl mx-auto">
          <button
            ref={menuButtonRef}
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-md hover:bg-tint"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <LogoSmall size={30} tone="blue" className="shrink-0" />
          <div
            className="flex-1 max-w-xl mx-1 sm:mx-4 relative"
            ref={searchRef}
          >
            <button
              onClick={() => setSearchOpen(true)}
              className="w-full h-9 px-3 bg-tint border border-hairline rounded-md text-sm text-muted flex items-center gap-2 hover:border-accent/50"
              aria-label="Open command palette"
            >
              <Search className="w-4 h-4" />
              <span className="flex-1 text-left hidden sm:block">
                Search jobs, candidates, pages...
              </span>
              <span className="flex-1 text-left sm:hidden">Search</span>
              <kbd className="px-1.5 py-0.5 text-[11px] bg-white border border-hairline rounded">
                Ctrl K
              </kbd>
            </button>
            {searchOpen && (
              <div
                className="fixed inset-0 z-[70] bg-black/30 p-3 sm:pt-[12vh]"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget)
                    setSearchOpen(false);
                }}
              >
                <div
                  className="mx-auto w-full max-w-xl bg-white border border-hairline rounded-lg shadow-popover overflow-hidden"
                  ref={searchDialogRef}
                  tabIndex={-1}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Command palette"
                >
                  <div className="flex items-center gap-2 px-4 border-b border-hairline">
                    <Search className="w-4 h-4 text-muted" />
                    <input
                      ref={searchInputRef}
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && commands[0])
                          openPath(commands[0].path);
                      }}
                      className="w-full py-4 text-sm outline-none"
                      placeholder="Search pages and actions..."
                      aria-label="Search commands"
                    />
                    <button
                      onClick={() => setSearchOpen(false)}
                      aria-label="Close search"
                      className="text-muted"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-[55vh] overflow-y-auto p-2">
                    {commandJobs.isFetching || commandCandidates.isFetching ? (
                      <p className="px-3 py-2 text-xs text-muted">
                        Searching jobs and candidates…
                      </p>
                    ) : null}
                    {commands.length ? (
                      commands.map((command) => (
                        <button
                          key={`${command.label}-${command.path}`}
                          onClick={() => openPath(command.path)}
                          className="w-full flex justify-between items-center text-left px-3 py-2.5 rounded-md hover:bg-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <span className="text-sm text-ink">
                            {command.label}
                          </span>
                          <span className="text-xs text-muted">
                            {command.hint}
                          </span>
                        </button>
                      ))
                    ) : !commandJobs.isFetching &&
                      !commandCandidates.isFetching ? (
                      <p className="p-4 text-sm text-muted">
                        No matching records or actions.
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => navigate("/ai-recruiter")}
            className="p-2 rounded-md hover:bg-tint text-muted hover:text-ink"
            aria-label="Open AI Recruiter"
          >
            <Bot className="w-5 h-5" />
          </button>
          <div className="relative" ref={notificationsRef}>
            <button
              type="button"
              onClick={() => {
                const opening = !notificationsOpen;
                setNotificationsOpen(opening);
                if (opening) void refetchNotifications();
              }}
              className="relative p-2 rounded-md hover:bg-tint text-muted hover:text-ink"
              aria-label={`Notifications, ${unreadCount} unread`}
              aria-expanded={notificationsOpen}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-accent text-white text-[10px] rounded-full flex items-center justify-center">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            {notificationsOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-[min(360px,92vw)] bg-white border border-hairline rounded-lg shadow-popover z-[80]"
                role="dialog"
                aria-label="Notifications"
              >
                <div className="p-3 border-b border-hairline flex items-center justify-between">
                  <h3 className="font-medium text-sm">Notifications</h3>
                  <button
                    onClick={() => markAllRead.mutate()}
                    disabled={!unreadCount || markAllRead.isPending}
                    className="text-xs text-accent disabled:text-muted"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notificationsLoading ? (
                    <p className="p-5 text-center text-sm text-muted">
                      Loading notifications…
                    </p>
                  ) : notificationsError ? (
                    <div className="p-5 text-center text-sm text-muted">
                      <p>Notifications could not be loaded.</p>
                      <button
                        type="button"
                        onClick={() => void refetchNotifications()}
                        className="text-accent mt-2"
                      >
                        Try again
                      </button>
                    </div>
                  ) : notifications.slice(0, 5).length ? (
                    notifications.slice(0, 5).map((item) => (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (!item.read) markRead.mutate(item.id);
                          setNotificationsOpen(false);
                          item.link
                            ? navigate(item.link)
                            : navigate("/notifications");
                        }}
                        className="w-full text-left p-3 border-b border-hairline last:border-0 hover:bg-tint"
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-1 w-1.5 h-1.5 rounded-full ${item.read ? "bg-hairline" : "bg-accent"}`}
                          />
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium text-ink">
                              {item.title}
                            </span>
                            <span className="block text-xs text-muted mt-0.5 line-clamp-2">
                              {item.body}
                            </span>
                            <span className="block text-[11px] text-muted mt-1">
                              {new Date(item.createdAt).toLocaleString()}
                            </span>
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <p className="p-5 text-center text-sm text-muted">
                      No notifications yet.
                    </p>
                  )}
                </div>
                <button
                  onClick={() => navigate("/notifications")}
                  className="w-full p-3 text-sm text-accent border-t border-hairline"
                >
                  View all notifications
                </button>
              </div>
            )}
          </div>
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setProfileMenuOpen((open) => !open)}
              className="flex items-center gap-2 p-1 rounded-md hover:bg-tint"
              aria-label="Profile menu"
              aria-expanded={profileMenuOpen}
            >
              <span className="w-8 h-8 rounded-full bg-tint border border-hairline flex items-center justify-center overflow-hidden">
                {user?.avatarUrl ? (
                  <ProtectedImage
                    src={user.avatarUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-semibold text-accent">
                    {user?.fullName?.charAt(0) ?? "U"}
                  </span>
                )}
              </span>
              <span className="hidden md:block text-left max-w-36">
                <span className="block text-sm font-medium text-ink truncate">
                  {user?.fullName}
                </span>
                <span className="block text-xs text-muted truncate">
                  {user?.email}
                </span>
              </span>
            </button>
            {profileMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-hairline rounded-lg shadow-popover z-50 py-1">
                <div className="px-3 py-2 border-b border-hairline">
                  <p className="text-sm font-medium text-ink truncate">
                    {user?.fullName}
                  </p>
                  <p className="text-xs text-muted truncate">{user?.email}</p>
                  {user?.isDemo && (
                    <span className="inline-flex mt-2 rounded border border-hairline bg-tint px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Demo data
                    </span>
                  )}
                </div>
                <button
                  onClick={() => openPath("/profile")}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-muted hover:text-ink hover:bg-tint"
                >
                  <User className="w-4 h-4" />
                  View profile
                </button>
                <button
                  onClick={() => openPath("/settings")}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-muted hover:text-ink hover:bg-tint"
                >
                  <Settings className="w-4 h-4" />
                  Account settings
                </button>
                <button
                  onClick={() => openPath("/shortcuts")}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-muted hover:text-ink hover:bg-tint"
                >
                  <Command className="w-4 h-4" />
                  Keyboard shortcuts
                </button>
                <button
                  onClick={() => void handleLogout()}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 border-t border-hairline"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {sidebarOpen && (
        <button
          className="fixed inset-0 bg-black/30 z-40 cursor-default"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation overlay"
        />
      )}
      <aside
        id="app-sidebar"
        ref={sidebarRef}
        className={`fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] bg-white border-r border-hairline transform transition-transform duration-200 ease-out ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Main navigation"
        aria-hidden={!sidebarOpen}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-hairline">
          <LogoSmall size={30} />
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-md hover:bg-tint"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <nav className="h-[calc(100%-122px)] overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              onClick={() => setSidebarOpen(false)}
              className={navLinkClass}
            >
              <item.icon className="w-[18px] h-[18px]" strokeWidth={1.7} />
              {item.label}
              {item.path === "/notifications" && unreadCount > 0 && (
                <span className="ml-auto text-xs text-accent tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="absolute bottom-0 inset-x-0 p-3 border-t border-hairline">
          <div className="flex items-center gap-3 px-2 py-2">
            <span className="w-8 h-8 rounded-full bg-tint flex items-center justify-center text-sm font-semibold text-accent">
              {user?.fullName?.charAt(0) ?? "U"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate">
                {user?.fullName}
              </span>
              <span className="block text-xs text-muted truncate">
                {user?.email}
              </span>
            </span>
          </div>
          <button
            onClick={() => void handleLogout()}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="pt-14 pb-20 md:pb-6 min-h-screen">
        <div className="max-w-screen-2xl mx-auto p-4 sm:p-6">
          {!isOnline && (
            <div
              className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-hairline bg-tint px-3 py-3"
              role="alert"
            >
              <div>
                <p className="text-sm font-medium">You are offline</p>
                <p className="text-xs text-muted">
                  Changes that need the server may not save. Your current form
                  input remains on this page.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void retryWorkspaceRequests()}
                className="btn-secondary"
              >
                Retry connection
              </button>
            </div>
          )}
          <Outlet />
        </div>
      </main>
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-hairline grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        {[
          { path: "/", label: "Home", icon: Home },
          { path: "/jobs", label: "Jobs", icon: Briefcase },
          { path: "/ai-recruiter", label: "AI", icon: Bot },
          { path: "/candidates", label: "Candidates", icon: Users },
        ].map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) =>
              `min-h-14 flex flex-col items-center justify-center gap-1 text-[10px] ${isActive ? "text-accent" : "text-muted"}`
            }
          >
            <item.icon className="w-[18px] h-[18px]" />
            {item.label}
          </NavLink>
        ))}
        <button
          onClick={() => setSidebarOpen(true)}
          className="min-h-14 flex flex-col items-center justify-center gap-1 text-[10px] text-muted"
        >
          <Menu className="w-[18px] h-[18px]" />
          Menu
        </button>
      </nav>
    </div>
  );
}
