import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  KeyRound,
  Scale,
  Database,
  Save,
  Download,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";

type ProfileData = {
  notificationsEnabled: boolean;
  profile?: { notificationPrefs?: Record<string, boolean> | null } | null;
  scoringProfile?: {
    requiredSkillsWeight: number;
    experienceWeight: number;
    projectWeight: number;
    preferredSkillsWeight: number;
    educationWeight: number;
  } | null;
  aiStatus?: {
    configured: boolean;
    model: string;
    quotaManagedByProvider?: boolean;
  };
};

const defaults = {
  requiredSkillsWeight: 40,
  experienceWeight: 25,
  projectWeight: 20,
  preferredSkillsWeight: 10,
  educationWeight: 5,
};

export default function SettingsPage() {
  const [tab, setTab] = useState("notifications");
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [prefs, setPrefs] = useState({
    notificationsEnabled: true,
    general: true,
    interviews: true,
    resumeBatches: true,
    candidateStages: true,
  });
  const [weights, setWeights] = useState(defaults);
  const [message, setMessage] = useState("");
  const savedPrefsSnapshot = useRef("");
  const savedWeightsSnapshot = useRef("");
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<ProfileData>({
    queryKey: ["profile"],
    queryFn: () => api.get<ProfileData>("/profile/me").then((r) => r.data),
  });

  useEffect(() => {
    if (data) {
      const saved = data.profile?.notificationPrefs ?? {};
      const nextPrefs = {
        notificationsEnabled: data.notificationsEnabled,
        general: saved.general ?? true,
        interviews: saved.interviews ?? true,
        resumeBatches: saved.resumeBatches ?? true,
        candidateStages: saved.candidateStages ?? true,
      };
      setPrefs(nextPrefs);
      savedPrefsSnapshot.current = JSON.stringify(nextPrefs);
      const nextWeights = data.scoringProfile
        ? {
            requiredSkillsWeight: data.scoringProfile.requiredSkillsWeight,
            experienceWeight: data.scoringProfile.experienceWeight,
            projectWeight: data.scoringProfile.projectWeight,
            preferredSkillsWeight: data.scoringProfile.preferredSkillsWeight,
            educationWeight: data.scoringProfile.educationWeight,
          }
        : defaults;
      setWeights(nextWeights);
      savedWeightsSnapshot.current = JSON.stringify(nextWeights);
    }
  }, [data]);

  const passwordMutation = useMutation({
    mutationFn: () =>
      api.post("/auth/change-password", {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      }),
    onSuccess: () => {
      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      setMessage("Password changed. Other sessions have been signed out.");
    },
  });
  const prefsMutation = useMutation({
    mutationFn: () =>
      api.patch("/profile/prefs", {
        notificationsEnabled: prefs.notificationsEnabled,
        notificationPrefs: {
          general: prefs.general,
          interviews: prefs.interviews,
          resumeBatches: prefs.resumeBatches,
          candidateStages: prefs.candidateStages,
        },
      }),
    onSuccess: async () => {
      savedPrefsSnapshot.current = JSON.stringify(prefs);
      setMessage("Notification preferences saved.");
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });
  const weightsMutation = useMutation({
    mutationFn: () => api.post("/profile/scoring-weights", weights),
    onSuccess: async () => {
      savedWeightsSnapshot.current = JSON.stringify(weights);
      setMessage("Scoring weights saved.");
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });

  const pendingSettings =
    (tab === "notifications" &&
      Boolean(savedPrefsSnapshot.current) &&
      JSON.stringify(prefs) !== savedPrefsSnapshot.current) ||
    (tab === "scoring" &&
      Boolean(savedWeightsSnapshot.current) &&
      JSON.stringify(weights) !== savedWeightsSnapshot.current) ||
    (tab === "password" &&
      Object.values(passwords).some((value) => value.length > 0));
  useUnsavedChanges("settings-page", pendingSettings);

  const weightTotal = Object.values(weights).reduce(
    (sum, value) => sum + value,
    0,
  );
  const updateWeight = (key: keyof typeof weights, value: number) =>
    setWeights((current) => ({ ...current, [key]: value }));
  const exportData = async () => {
    const response = await api.get<Record<string, unknown>>("/profile/export");
    const blob = new Blob([JSON.stringify(response.data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "otech-data-export.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const tabs = [
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "password", label: "Password", icon: KeyRound },
    { id: "scoring", label: "Scoring weights", icon: Scale },
    { id: "data", label: "Data and AI", icon: Database },
  ];

  if (isLoading) return <div className="card h-72 animate-pulse" />;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted mt-1">
          Control account security, notification behavior and candidate scoring
          weights.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5">
        <nav className="flex lg:flex-col gap-1 overflow-x-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setMessage("");
              }}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-sm whitespace-nowrap ${tab === item.id ? "bg-tint text-ink" : "text-muted hover:bg-tint"}`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {tab === "notifications" && (
            <section className="card space-y-4">
              <div>
                <h2 className="font-semibold">Notification preferences</h2>
                <p className="text-xs text-muted mt-1">
                  Choose which events appear in your in-app workspace
                  notifications. Email delivery is not configured.
                </p>
              </div>
              <label className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-sm font-medium">
                    Enable notifications
                  </span>
                  <span className="block text-xs text-muted">
                    Turn in-app alerts on or off.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={prefs.notificationsEnabled}
                  onChange={(e) =>
                    setPrefs((current) => ({
                      ...current,
                      notificationsEnabled: e.target.checked,
                    }))
                  }
                />
              </label>
              <div className="border-t border-hairline pt-3 space-y-3">
                {(
                  [
                    ["general", "General workspace updates"],
                    ["interviews", "Interview reminders"],
                    ["resumeBatches", "Resume batch progress"],
                    ["candidateStages", "Candidate stage changes"],
                  ] as Array<[keyof typeof prefs, string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between text-sm"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      disabled={!prefs.notificationsEnabled}
                      onChange={(e) =>
                        setPrefs((current) => ({
                          ...current,
                          [key]: e.target.checked,
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
              <button
                onClick={() => prefsMutation.mutate()}
                disabled={prefsMutation.isPending}
                className="btn-primary"
              >
                <Save className="w-4 h-4" />
                {prefsMutation.isPending ? "Saving…" : "Save preferences"}
              </button>
            </section>
          )}
          {tab === "password" && (
            <section className="card max-w-xl">
              <h2 className="font-semibold">Change password</h2>
              <p className="text-xs text-muted mt-1 mb-4">
                Use at least 8 characters with uppercase, lowercase and a
                number.
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setMessage("");
                  passwordMutation.mutate();
                }}
                className="space-y-3"
              >
                <label className="block text-xs text-muted">
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={passwords.currentPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        currentPassword: e.target.value,
                      }))
                    }
                    className="input-base mt-1"
                  />
                </label>
                <label className="block text-xs text-muted">
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={passwords.newPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        newPassword: e.target.value,
                      }))
                    }
                    className="input-base mt-1"
                  />
                </label>
                <label className="block text-xs text-muted">
                  Confirm new password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={passwords.confirmPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        confirmPassword: e.target.value,
                      }))
                    }
                    className="input-base mt-1"
                  />
                </label>
                {passwords.confirmPassword &&
                  passwords.newPassword !== passwords.confirmPassword && (
                    <p className="text-xs text-red-600">
                      Passwords do not match.
                    </p>
                  )}
                <button
                  type="submit"
                  disabled={
                    passwordMutation.isPending ||
                    passwords.newPassword.length < 8 ||
                    passwords.newPassword !== passwords.confirmPassword
                  }
                  className="btn-primary"
                >
                  <KeyRound className="w-4 h-4" />
                  Update password
                </button>
              </form>
              {passwordMutation.isError && (
                <p className="text-sm text-red-600 mt-3">
                  {passwordMutation.error instanceof Error
                    ? passwordMutation.error.message
                    : "Password update failed."}
                </p>
              )}
            </section>
          )}
          {tab === "scoring" && (
            <section className="card">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <h2 className="font-semibold">
                    Default candidate scoring weights
                  </h2>
                  <p className="text-xs text-muted mt-1">
                    Weights are normalized to 100 and applied to future
                    evaluations.
                  </p>
                </div>
                <span
                  className={`text-sm font-semibold num ${weightTotal === 100 ? "text-ink" : "text-red-600"}`}
                >
                  {weightTotal}% / 100%
                </span>
              </div>
              <div className="space-y-4 mt-5">
                {(
                  [
                    ["requiredSkillsWeight", "Required skills"],
                    ["experienceWeight", "Relevant experience"],
                    ["projectWeight", "Project relevance"],
                    ["preferredSkillsWeight", "Preferred skills"],
                    ["educationWeight", "Education"],
                  ] as Array<[keyof typeof weights, string]>
                ).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="flex justify-between text-sm mb-2">
                      <span>{label}</span>
                      <span className="num">{weights[key]}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={weights[key]}
                      onChange={(e) =>
                        updateWeight(key, Number(e.target.value))
                      }
                      className="w-full accent-accent"
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted mt-4">
                Scores support human review. They do not decide outcomes.
              </p>
              <button
                onClick={() => weightsMutation.mutate()}
                disabled={weightsMutation.isPending || weightTotal !== 100}
                className="btn-primary mt-4"
              >
                <Save className="w-4 h-4" />
                Save weights
              </button>
            </section>
          )}
          {tab === "data" && (
            <div className="space-y-4">
              <section className="card">
                <div className="flex gap-3">
                  <ShieldCheck className="w-5 h-5 text-muted mt-0.5" />
                  <div>
                    <h2 className="font-semibold">AI service status</h2>
                    <p className="text-sm text-muted mt-1">
                      {data?.aiStatus?.configured
                        ? `Gemini is configured (${data.aiStatus.model}). Usage limits and billing are managed by your Google AI project. Your OTech conversations are saved in your workspace.`
                        : "Gemini API key is not configured. Supported features use manual fallback mode until you add a key to the API environment."}
                    </p>
                    <p className="text-xs text-muted mt-2">
                      The API key is never shown in the browser.
                    </p>
                  </div>
                </div>
              </section>
              <section className="card">
                <div className="flex gap-3">
                  <Database className="w-5 h-5 text-muted mt-0.5" />
                  <div className="flex-1">
                    <h2 className="font-semibold">Export workspace data</h2>
                    <p className="text-sm text-muted mt-1">
                      Download your jobs, candidate records, resumes metadata,
                      interviews and activity history in JSON format.
                    </p>
                    <button
                      onClick={() =>
                        void exportData().catch((error: unknown) =>
                          setMessage(
                            error instanceof Error
                              ? error.message
                              : "Export failed.",
                          ),
                        )
                      }
                      className="btn-secondary mt-3"
                    >
                      <Download className="w-4 h-4" />
                      Download JSON export
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
          {message && (
            <p className="text-sm text-green-700 mt-3" role="status">
              {message}
            </p>
          )}
          {(prefsMutation.isError || weightsMutation.isError) && (
            <p className="text-sm text-red-600 mt-3" role="alert">
              {(prefsMutation.error ?? weightsMutation.error) instanceof Error
                ? (prefsMutation.error ?? weightsMutation.error)?.message
                : "Could not save settings."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
